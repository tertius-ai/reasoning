"""Why a model call was refused before submission: a fixed allowlist of reasons with static guidance."""

from .store import StoreError

# Reason: what the check found, and what to change. Nothing here comes from an exception, a prompt or a provider.
REFUSALS = {
    "goal_budget": (
        "The goal's budget cannot cover the next model call.",
        "Create a new goal with a larger budget, or with a less expensive model.",
    ),
    "goal_deadline": (
        "The goal's time limit has passed.",
        "Create a new goal with a longer time limit to continue from the retained work.",
    ),
    "goal_inactive": (
        "The goal is no longer active.",
        "Resume the goal if it is paused or blocked, or create a new one.",
    ),
    "agents_paused": (
        "This request's agents are paused.",
        "Resume the paused request to continue.",
    ),
    "run_cancelled": (
        "This run was cancelled before its next model call.",
        "Send a new message to continue from the retained work.",
    ),
    "run_superseded": (
        "This attempt had already been stopped or replaced before its next model call.",
        "Check the topic for a newer reply before asking again.",
    ),
    "reviewer_changed": (
        "The topic's review settings no longer allow this reviewer model.",
        "Check the reviewer model and whether reviews are enabled in the topic's settings, then request a new review.",
    ),
    "requester_access": (
        "The person who requested this run can no longer write in this topic.",
        "Ask an administrator to restore their access, or have someone with write access ask again.",
    ),
    "key_disabled": (
        "The organization's provider key for this run is disabled.",
        "Ask again to use the organization's current key. If none is enabled, an administrator should add one.",
    ),
    "context_too_long": (
        "The conversation and tool results leave no room for an answer in this model's context window, by the server's "
        "conservative size estimate.",
        "Continue in a new topic, or choose a model with a larger context window.",
    ),
    "output_limit": (
        "The requested output limit is above the model's advertised maximum.",
        "Lower the output limit, or choose another model.",
    ),
    "attachment_access": (
        "An attachment in this run's context is no longer available to the person who requested it.",
        "Restore access to the attachment, or ask again without it.",
    ),
    "knowledge_access": (
        "A topic whose knowledge this run used is no longer available to the person who requested it.",
        "Restore access to that topic, or ask again without its knowledge.",
    ),
}
# Codes that stop a run wherever it is, and the admission reason each one gives its next call.
STOPS = {
    "cancel_requested": "run_cancelled",
    "agents_paused": "agents_paused",
    "goal_stopped": "goal_inactive",
    "reviewer_authorization_changed": "reviewer_changed",
    "requester_unavailable": "requester_access",
    "key_disabled": "key_disabled",
}
FIGURES = ("used_microusd", "limit_microusd", "estimate_microusd")


def dollars(microusd: int) -> str:
    """An exact amount with at least cents: small calls must not read as $0.00."""
    whole, fraction = f"{microusd / 1_000_000:,.6f}".split(".")
    return "$" + whole + "." + fraction.rstrip("0").ljust(2, "0")


def refusal_diagnostics(reason: object, figures: object = None) -> dict | None:
    """Public diagnostics for an allowlisted reason; any other reason has none, so readers fall back to the error code.

    ``figures`` are the goal's amounts in micro-USD, shown only for a budget refusal and only when all are valid.
    """
    if not isinstance(reason, str) or reason not in REFUSALS:
        return None
    message, action = REFUSALS[reason]
    result = {"category": "admission", "refusal": reason, "message": message, "action": action}
    if reason == "goal_budget" and isinstance(figures, dict):
        amounts = {key: figures.get(key) for key in FIGURES}
        if all(type(value) is int and 0 <= value <= 10**15 for value in amounts.values()):
            result.update(amounts)
            result["message"] += (
                f" {dollars(amounts['used_microusd'])} of its {dollars(amounts['limit_microusd'])} is used or held, "
                f"and the next call is estimated at {dollars(amounts['estimate_microusd'])}."
            )
    return result


class AdmissionRefused(StoreError):
    """A refused admission check, named by an allowlisted reason beside the unchanged error for API callers."""

    def __init__(self, status: int, message: str, reason: str, **figures: int):
        super().__init__(status, message)
        self.diagnostics = refusal_diagnostics(reason, figures)


def refused_by(reason: str, check, *arguments):
    """Run an access check, naming its refusal; a refusal that is already named keeps its own reason."""
    try:
        return check(*arguments)
    except AdmissionRefused:
        raise
    except StoreError as exc:
        raise AdmissionRefused(exc.status, exc.message, reason) from exc
