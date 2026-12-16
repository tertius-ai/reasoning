"""A refused model call records which admission check refused it and what to change, never the exception's text."""

import asyncio
import json
import time

import httpx
import pytest
from test_organization_research_workbench import ReviewerFixture, source_run
from test_public_inference import MODELS, QUOTES, prepare
from test_public_media import upload
from test_public_research_agent import ResearchFixture
from test_public_server import installation as installation

from reasoning_ledger.server.admission import REFUSALS, STOPS, AdmissionRefused, dollars, refusal_diagnostics, refused_by
from reasoning_ledger.server.inference_worker import InferenceWorker
from reasoning_ledger.server.openrouter import ProviderError, Quote, safe_diagnostics
from reasoning_ledger.server.research_agent import ResearchAgent
from reasoning_ledger.server.research_goals import ResearchGoals
from reasoning_ledger.server.research_media import ResearchMedia
from reasoning_ledger.server.research_provider import ResearchCompletion
from reasoning_ledger.server.research_reviews import ResearchReviews
from reasoning_ledger.server.store import StoreError
from reasoning_ledger.server.usage_store import UsageStore

RAW = "raw exception detail"
PAYLOAD = {"messages": [{"role": "user", "content": "Continue"}]}


def write(state, statement, *values):
    with state.store.transaction(write=True) as db:
        db.execute(statement, values)


def captured_quote(row):
    return Quote(**json.loads(row["quote_json"]))


def goal_run(installation, fixture):
    _, state, _, owner, topics = prepare(installation)
    goals = ResearchGoals(state)
    goal = goals.create(owner["user_id"], owner["organization_id"], topics[1]["id"], client_id="admission-goal",
                        objective="Prove reflexivity", acceptance=["A proof"], model=MODELS[0], budget_microusd=1_000_000,
                        max_turns=10, max_tool_calls=100, duration_seconds=3600)
    asyncio.run(goals.dispatch(fixture.provider))
    return state, owner, state.claim(), goal


def refuse(installation, reason):
    """A claimed run whose next call one check refuses, with the payload of that call."""
    if reason.startswith("goal"):
        state, _, row, goal = goal_run(installation, ResearchFixture())
        change = {"goal_budget": "budget_microusd=1", "goal_deadline": f"deadline_at={int(time.time()) - 1}",
                  "goal_inactive": "status='paused'"}[reason]
        write(state, f"UPDATE agent_goals SET {change} WHERE id=?", goal["id"])
        return state, row, PAYLOAD
    state, owner, topics, row, tools = source_run(installation)
    user, org = owner["user_id"], owner["organization_id"]
    if reason == "reviewer_changed":
        claim = tools.invoke("ledger_claim", {"statement": "The integer 2 equals itself."})["result"]
        proof = tools.invoke("ledger_prove", {"claim_id": claim["claim_id"], "argument": "Reflexivity."})["result"]
        ResearchReviews(state).request(tools, proof_id=proof["proof_id"])
        state.finish(row, "succeeded", no_charge=True)
        asyncio.run(ResearchReviews(state).dispatch(ReviewerFixture().provider))
        row = state.claim()
        write(state, "UPDATE research_topic_settings SET reviewer_model='test/other' WHERE topic_id=?", topics[1]["id"])
    elif reason == "agents_paused":
        write(state, "UPDATE topic_agent_threads SET status='paused' WHERE root_run=?", row["id"])
    elif reason == "run_cancelled":
        state.cancel(user, org, row["id"])
    elif reason == "run_superseded":
        write(state, "UPDATE llm_runs SET attempt_id='another-attempt' WHERE id=?", row["id"])
    elif reason == "requester_access":
        write(state, "UPDATE memberships SET role='viewer' WHERE user_id=?", user)
    elif reason == "key_disabled":
        state.store.disable_key(user, org, row["key_id"])
    elif reason == "output_limit":
        row["parameters_json"] = json.dumps({**json.loads(row["parameters_json"]), "max_completion_tokens": 8193})
    elif reason == "context_too_long":
        return state, row, {"messages": [{"role": "user", "content": "x" * 200_000}]}
    elif reason == "attachment_access":
        attachment = upload(ResearchMedia(state.store), owner, topics[0]["id"])
        write(state, "UPDATE research_contexts SET snapshot_json=json_set(snapshot_json,'$.attachments',json(?)) WHERE request_id=?",
              json.dumps([{"url": attachment["url"], "sha256": attachment["sha256"]}]), row["request_id"])
        write(state, "UPDATE topics SET deleted_at=1 WHERE id=?", topics[0]["id"])
        return state, row, {"messages": [{"role": "user", "content": attachment["markdown"]}]}
    elif reason == "knowledge_access":
        write(state, "UPDATE research_contexts SET snapshot_json=json_set(snapshot_json,'$.knowledge_source_topics',json(?)) "
              "WHERE request_id=?", json.dumps([topics[0]["id"]]), row["request_id"])
        write(state, "UPDATE topics SET deleted_at=1 WHERE id=?", topics[0]["id"])
    return state, row, PAYLOAD


@pytest.mark.parametrize("reason", REFUSALS)
def test_each_admission_check_names_its_refusal_and_submits_nothing(installation, reason):
    state, row, payload = refuse(installation, reason)
    fixture = ResearchFixture("final")
    completion = ResearchCompletion(state, fixture.provider, row, captured_quote(row))
    with pytest.raises(ProviderError) as refused:
        completion.complete(payload, timeout=5)
    assert refused.value.code == completion.failure_code == "execution_not_authorized" and refused.value.no_charge
    assert fixture.requests == [] and completion.refusal["refusal"] == reason
    assert completion.refusal["message"].startswith(REFUSALS[reason][0]) and completion.refusal["action"] == REFUSALS[reason][1]


@pytest.mark.parametrize("reason", ["goal_deadline", "goal_inactive"])
def test_goal_admission_separates_a_passed_deadline_from_an_inactive_goal(installation, reason):
    # Without an agent thread, the reservation's own goal check is the one that refuses.
    state, row, payload = refuse(installation, reason)
    write(state, "DELETE FROM topic_agent_threads WHERE root_run=?", row["id"])
    completion = ResearchCompletion(state, ResearchFixture("final").provider, row, captured_quote(row))
    with pytest.raises(ProviderError):
        completion.complete(payload, timeout=5)
    assert completion.refusal["refusal"] == reason


def test_a_goal_budget_refusal_after_a_paid_call_shows_its_figures_on_the_run_and_in_its_message(installation):
    fixture = ResearchFixture("checkpoint_credit")
    state, owner, row, goal = goal_run(installation, fixture)

    def spend(request):
        response = fixture.handle(request)
        write(state, "UPDATE agent_goals SET budget_microusd=20 WHERE id=?", goal["id"])
        return response

    fixture.provider.transport = httpx.MockTransport(spend)
    ResearchAgent(state, fixture.provider, row, captured_quote(row)).execute()
    run = state.run(owner["user_id"], owner["organization_id"], row["id"])
    assert len(fixture.requests) == 1 and run["status"] == "failed" and run["error_code"] == "execution_not_authorized"
    assert run["accounting_state"] == "settled" and run["actual_microusd"] == 8
    diagnostics = run["diagnostics"]
    assert diagnostics["refusal"] == "goal_budget"
    assert diagnostics["used_microusd"] == 8 and diagnostics["limit_microusd"] == 20 and diagnostics["estimate_microusd"] > 12
    assert "$0.000008 of its $0.00002 is used or held" in diagnostics["message"]
    with state.store.transaction() as db:
        message = db.execute("SELECT content FROM messages WHERE id=?", (run["message_id"],)).fetchone()[0]
    assert diagnostics["message"] in message and diagnostics["action"] in message
    # The paid call before the refusal keeps its own successful receipt.
    call = UsageStore(state.store).calls(owner["user_id"], owner["organization_id"])["calls"][0]
    assert call["status"] == "succeeded" and not call["diagnostics"]


@pytest.mark.parametrize("stop", ["key_disabled", "agents_paused", "requester_unavailable", "goal_stopped"])
def test_a_stopped_run_keeps_its_code_and_explains_what_to_change(installation, stop):
    reason = {"requester_unavailable": "requester_access", "goal_stopped": "goal_deadline"}.get(stop, stop)
    state, row, _ = refuse(installation, reason)
    ResearchAgent(state, ResearchFixture("final").provider, row, captured_quote(row)).execute()
    with state.store.transaction() as db:
        run = dict(db.execute("SELECT status,error_code FROM llm_runs WHERE id=?", (row["id"],)).fetchone())
        diagnostics = UsageStore.diagnostics(db, row["id"])
    assert run == {"status": "cancelled", "error_code": stop} and diagnostics["refusal"] == reason


def test_a_queued_run_stopped_before_it_starts_explains_why_but_a_persons_cancel_does_not(installation):
    _, state, _, owner, topics = prepare(installation)
    user, org, topic = owner["user_id"], owner["organization_id"], topics[1]["id"]
    parameters = state.parameters([MODELS[0]], 256, 50, None)
    state.enqueue(user, org, topic, "cancelled-by-person", parameters, [QUOTES[0]])
    row = state.claim()
    state.cancel(user, org, row["id"])
    state.finish(row, "cancelled", no_charge=True, error="cancel_requested")
    assert state.run(user, org, row["id"])["diagnostics"] is None
    queued = state.enqueue(user, org, topic, "stopped-in-queue", parameters, [QUOTES[0]])[0]
    state.store.disable_key(user, org, row["key_id"])
    assert state.claim() is None
    run = state.run(user, org, queued["id"])
    assert run["error_code"] == "key_disabled" and run["diagnostics"]["refusal"] == "key_disabled"


@pytest.mark.parametrize("named", [True, False])
def test_a_plain_reply_records_its_refusal_and_never_the_exception_text(installation, monkeypatch, named):
    _, state, _, owner, topics = prepare(installation)
    user, org = owner["user_id"], owner["organization_id"]
    state.enqueue(user, org, topics[1]["id"], "plain-refusal", state.parameters([MODELS[0]], 256, 50, None), [QUOTES[0]])
    row = state.claim()
    write(state, "DELETE FROM research_contexts WHERE request_id=?", row["request_id"])

    def refused(_):
        raise AdmissionRefused(409, RAW, "run_superseded") if named else StoreError(409, RAW)

    monkeypatch.setattr(state, "execution_key", refused)
    fixture = ResearchFixture("final")
    asyncio.run(InferenceWorker(state, fixture.provider)._execute(row))
    run = state.run(user, org, row["id"])
    assert run["status"] == "failed" and run["error_code"] == "execution_not_authorized" and fixture.requests == []
    # A refusal without an allowlisted reason leaves the generic explanation to the reader.
    assert run["diagnostics"] == (refusal_diagnostics("run_superseded") if named else None)
    assert RAW not in json.dumps(run) + json.dumps(state.events(user, org, row["id"], 0))


def test_a_refused_summary_of_earlier_messages_is_not_reported_as_an_internal_error(installation, monkeypatch):
    state, owner, _, row, _ = source_run(installation)
    agent = ResearchAgent(state, ResearchFixture("final").provider, row, captured_quote(row))

    def refused(*_):
        raise AdmissionRefused(400, RAW, "context_too_long")

    monkeypatch.setattr(state, "output_capacity", refused)
    with pytest.raises(ProviderError):
        agent._compaction_complete(PAYLOAD, 5)
    assert agent._finish("failed", no_charge=True, error=agent.client.failure_code)
    run = state.run(owner["user_id"], owner["organization_id"], row["id"])
    assert run["error_code"] == "execution_not_authorized" and run["diagnostics"]["refusal"] == "context_too_long"


def test_refusal_diagnostics_are_a_closed_allowlist():
    assert set(STOPS.values()) <= set(REFUSALS)
    for reason in REFUSALS:
        value = safe_diagnostics({"category": "admission", "refusal": reason, "message": RAW, "action": RAW, "body": RAW})
        assert value == refusal_diagnostics(reason) and RAW not in json.dumps(value)
    for reason in (RAW, None, [], {}):
        assert safe_diagnostics({"category": "admission", "refusal": reason, "message": RAW}) is None
    figures = {"used_microusd": 11_010_000, "limit_microusd": 12_000_000, "estimate_microusd": 3_276_543}
    exact = refusal_diagnostics("goal_budget", figures)
    assert "$11.01 of its $12.00 is used or held, and the next call is estimated at $3.276543." in exact["message"]
    assert safe_diagnostics(exact) == exact  # Reading a stored refusal again keeps its figures.
    for invalid in (RAW, -1, True, 1.5, 10**16, None):
        assert refusal_diagnostics("goal_budget", {**figures, "used_microusd": invalid}) == refusal_diagnostics("goal_budget")
    assert "used_microusd" not in refusal_diagnostics("key_disabled", figures)
    assert [dollars(value) for value in (0, 8, 1_500_000, 1_234_000_000)] == ["$0.00", "$0.000008", "$1.50", "$1,234.00"]


def test_naming_a_refusal_keeps_its_status_and_message_and_any_earlier_reason():
    def failing(error):
        raise error

    with pytest.raises(AdmissionRefused) as refused:
        refused_by("attachment_access", failing, StoreError(404, "not found"))
    assert (refused.value.status, refused.value.message) == (404, "not found")
    assert refused.value.diagnostics["refusal"] == "attachment_access"
    with pytest.raises(AdmissionRefused) as refused:
        refused_by("attachment_access", failing, AdmissionRefused(409, "stopped", "key_disabled"))
    assert refused.value.diagnostics["refusal"] == "key_disabled"
