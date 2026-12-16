import { ProviderDailySpend } from "./ProviderDailySpend";
import { schedulePoll, startPolling } from "./polling";
import { LIVE_SAFETY_POLL_MS, subscribeTopicEvents } from "./topicEvents";
import React, { lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { BetaConversation, definitiveRejection, pausedRun, requestModelReply } from "./BetaConversation";
import { Feedback, ForkOrigin, MessageActions } from "./ChatFeedback";
import { BotApprovalDialog, useBotApprovals } from "./BotApprovals";
import { BotConversation } from "./BotConversation";
import { withBotModels } from "./botModels";
import { availableEfforts } from "./ReasoningEffort";
import { editMentions, encodeMentions, MentionBinding } from "./composerMentions";
import { Brand } from "./Brand";
import { ComputeConversation } from "./ComputeConversation";
import { DirectConversation, DirectMessageMarks, DirectMessagePicker, NewDirectMessageButton, directPath, directUnread, directUnreadTotal, peopleInbox } from "./DirectMessages";
import { AttachFilesButton, MAX_DIRECT_ATTACHMENTS, PendingFile, PendingFiles, pendingFile } from "./DirectMedia";
import { HeaderIcon } from "./HeaderIcon";
import { KnowledgeLinks, KnowledgeView } from "./KnowledgeLinks";
import { ReplyBar, ReplyPointer, ThreadCount, ThreadDialog, continuesRun, threadReplyCounts } from "./MessageReplies";
import { forYouItems, forYouTally } from "./forYou";
import { additionReceipt, modelName, moveBlocked, moveTarget, replyThreads, shownInReply, threadAnswering } from "./ReplyAdditions";
import { MentionMirror, MentionSelf, MentionTag, chatTones, mentionFromHref, mentionInitials, speakerKey, speakerTone, toneClass } from "./mentions";
import { LazyView } from "./LazyView";
import { WorkflowConversation } from "./WorkflowConversation";
import { TopicActivity, orderedActivity } from "./TopicActivity";
import { WorkflowAttempt } from "./workflow-api";
import { WorkflowExecutionAttempt } from "./workflow-run-api";
import { ComputeAttempt } from "./compute-api";
import { ReplyFiles } from "./ReplyFiles";
import { ReplyFooter, continuation } from "./ReplyFooter";
import { ReplyBody, foldFor, useOpenReplies } from "./FoldedReply";
import { replyParts } from "./replySummary";
import { WorkingCard } from "./ReplyTimeline";
import { type AboutDraft, BroughtPanel, SideChatCard, answerTarget, groupTitle } from "./SideChatGroup";
import { PHONE, hidesMainChat, useMedia, useSideChatLayout } from "./sideChatLayout";
import { normalizeMathDelimiters, rehypeMath } from "./markdownMath";
import { catalogModel, keptReplyModel, modelOptionGroups } from "./modelRecommendations";
import { EffortPicker, ModelPicker, compactTokens } from "./ModelBrowser";
import { ResearchControls, RESEARCH_TOOLS, ResearchTool, TOOL_LABELS, goalCommand } from "./ResearchControls";
import { TopicCopyButton, TopicSystemPrompt } from "./TopicDiagnostics";
import { NavigationUsage, readNavigation, saveNavigation, Spend } from "./navigationState";
import { ThemeToggle } from "./ThemeToggle";
import { ShortcutsHelp, SlashCommandPalette, TOPIC_COMMANDS, TopicCommand, dispatchTopicCommand, useTopicCommand } from "./TopicCommands";
import { MarkdownMedia, MarkdownMediaLink, MediaScope, mediaReference, uploadMedia } from "./TopicMedia";
import { ReturnIcon } from "./ComposerIcons";
import { TexRequestDialog, texRequest } from "./TexRequestDialog";
import { EmailVerification, VerifyEmailBanner } from "./EmailVerification";
import { InvitationBanner } from "./InvitationJoin";
import { AccountSecurity } from "./PasswordRecovery";
import { BatchInvitations, InvitationDeliveryProgress } from "./BatchInvitations";
import { ProviderKeyUsage } from "./ProviderKeyUsage";
import { WhatsNew } from "./WhatsNew";
import { ReferenceCandidate, ReferenceContext, ReferenceLink, ReferenceResolver, ReferenceText, appLink, applicationHref, followApplicationLink, matchReferences,
  referenceCandidates, referenceFromHref, referenceQuery, referenceToken, remarkReferences, topicLink } from "./references";
import {
  Account, ApiError, Channel, EMPTY_HIERARCHY, Hierarchy, InferenceConfiguration, Invitation, InvitationMail, KeyMetadata, KIND_LABEL, KIND_SYMBOL, KnowledgeTool,
  BotModel, Member, MentionQuery, Message, ModelAttempt, ModelRun, Organization, ReplyAddition, OrganizationPrices, Presence, Project, ProjectMember, SearchResult, Session, Topic, TopicKind, aborted,
  authorLabel, decimalBudget, errorMessage, invitationEmailLabel, isOwnMessage, mentionMarkdown, mentionQuery, mentionText, mergeMessages, modelCatalog as sharedModelCatalog, organizationPath, readTopicSnapshot, rememberTopicSnapshot, request, sharedRequest, topicPath, PendingModelAttempt,
} from "./organization-api";

// Views opened by deliberate navigation load on first use.
const loadKnowledgeWorkspace = () => import("./KnowledgeWorkspace");
const KnowledgeWorkspace = lazy(() => loadKnowledgeWorkspace().then(module => ({ default: module.KnowledgeWorkspace })));
const KnowledgeBrowser = lazy(() => import("./KnowledgeBrowser").then(module => ({ default: module.KnowledgeBrowser })));
import { FeedbackAdministration, FeedbackButton } from "./Feedback";
import { NewestMessageButton, useUnseenMessages } from "./NewestMessage";
import { DirectTitle, type MessageJump } from "./DirectDetails";
const UserAdministration = lazy(() => import("./UserAdministration").then(module => ({ default: module.UserAdministration })));
const BotAdministration = lazy(() => import("./BotAdministration").then(module => ({ default: module.BotAdministration })));
const ComputeAdministration = lazy(() => import("./ComputeAdministration").then(module => ({ default: module.ComputeAdministration })));
const OrganizationModelBrowser = lazy(() => import("./OrganizationUsage").then(module => ({ default: module.OrganizationModelBrowser })));
const OrganizationUsagePanel = lazy(() => import("./OrganizationUsage").then(module => ({ default: module.OrganizationUsagePanel })));
const HelpPage = lazy(() => import("./HelpPage").then(module => ({ default: module.HelpPage })));
const UNAVAILABLE_LINK = "This link is unavailable. It may point to something that was removed, or that you cannot access.";
/** The first topic of a project, which a project link opens. */
const projectTopic = (hierarchy: Hierarchy, projectId: string) => hierarchy.topics.find(topic =>
  hierarchy.channels.some(channel => channel.id === topic.channel_id && channel.project_id === projectId))?.id;
const DirectConversationView = lazy(() => import("./DirectConversation").then(module => ({ default: module.DirectConversationView })));
const SideChat = lazy(() => import("./SideChat").then(module => ({ default: module.SideChat })));

/** ``addTo`` is the root run of a running model reply that the next message joins instead of starting its own. */
type Draft = { text: string; clientId: string; attempted: boolean; mentions?: MentionBinding[]; replyTo?: string; addTo?: string };
type Creation = "organization" | "project" | "channel" | "topic";
const newDraft = (): Draft => ({ text: "", clientId: crypto.randomUUID(), attempted: false });
/** Keep the current value when a refresh returns equal data, so dependent views and effects do not restart. */
export const unchanged = <T,>(current: T, next: T): T => JSON.stringify(current) === JSON.stringify(next) ? current : next;
// Stable renderer types and plugin lists preserve DOM selection across activity and message polling.
const messageRemarkPlugins = [remarkGfm, remarkMath, remarkReferences], messageRehypePlugins = [rehypeMath];
const messageMarkdownComponents: Components = {
  a: ({ children, href }) => {
    const mentioned = mentionFromHref(href);
    if (mentioned) return <MentionTag id={mentioned}>{children}</MentionTag>;
    const reference = referenceFromHref(href);
    if (reference) return <ReferenceLink kind={reference.kind} id={reference.id} />;
    const external = <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
    // A link to a topic file, which is how a data file is referenced, offers it for download.
    if (mediaReference(href)) return <MarkdownMediaLink href={href} fallback={external}>{children}</MarkdownMediaLink>;
    // Links into this application (message, topic and project links) navigate in place.
    return applicationHref(href) ? <a href={href} onClick={followApplicationLink}>{children}</a> : external;
  },
  p: ({ children, node }) => node?.children.some(child => child.type === "element" && child.tagName === "img")
    ? <div className="topic-media-paragraph">{children}</div> : <p>{children}</p>,
  img: ({ src, alt }) => <MarkdownMedia src={src} alt={alt} />,
};
/** Markdown and KaTeX are the expensive part of a message; render them again only when the source text changes. */
export const MessageMarkdown = React.memo(function MessageMarkdown({ markdown }: { markdown: string }) {
  return <ReactMarkdown remarkPlugins={messageRemarkPlugins} rehypePlugins={messageRehypePlugins} skipHtml
    components={messageMarkdownComponents}>{markdown}</ReactMarkdown>;
});
/** Side-chat text, in the side chat and in a group brought from one, and a streaming reply's summary; mentions in it are not resolved. */
const renderSideMarkdown = (markdown: string) => <MessageMarkdown markdown={normalizeMathDelimiters(markdown)} />;
export const prepareMessageAttempt = (draft: Draft): Draft => ({
  ...draft, clientId: draft.clientId || crypto.randomUUID(), attempted: true,
});
export const initializeDraft = (existing: Record<string, Draft>, key: string): Record<string, Draft> =>
  existing[key] ? existing : { ...existing, [key]: newDraft() };
export function agentCommand(text: string): "paused" | "active" | "cancelled" | null {
  const command = /^\/(pause|resume|stop)(?:\s+agents)?$/i.exec(text.trim());
  return command ? command[1].toLowerCase() === "pause" ? "paused" : command[1].toLowerCase() === "resume" ? "active" : "cancelled" : null;
}
export function resizeComposer(element: HTMLTextAreaElement): void {
  element.style.height = "auto";
  const maximum = Math.min(240, Math.max(80, window.innerHeight * .3));
  element.style.height = `${Math.min(element.scrollHeight, maximum)}px`;
  element.style.overflowY = element.scrollHeight > maximum ? "auto" : "hidden";
}
export function alphaMessageGroups(messages: Message[]): Message[][] {
  const groups: Message[][] = [];
  for (const message of messages) {
    const last = groups.at(-1)?.at(-1);
    // A reply starts its own group, so its pointer sits above the speaker's name.
    if (last && !message.reply_to && continuesRun(last, message)) groups.at(-1)!.push(message);
    else groups.push([message]);
  }
  return groups;
}

/**
 * The topic name in the top bar. Clicking it opens the topic's details, like a direct conversation's: the topic and its
 * channel, then for AI chats its research capabilities, System prompt, Research account and Project files (placed into
 * `researchSlot` by the conversation), then Follow, Copy topic link and Topic settings.
 */
export function TopicBreadcrumb({ channel, topic, subscribed, onFollow, onSettings, onCopyLink, researchSlot }: {
  channel?: Channel; topic: Topic; subscribed: boolean; onFollow: () => void; onSettings?: () => void; onCopyLink?: () => void;
  researchSlot?: (element: HTMLDivElement | null) => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (menu.current && ((event instanceof KeyboardEvent && event.key === "Escape")
        || (event instanceof PointerEvent && !menu.current.contains(event.target as Node)))) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, []);
  const choose = (action: () => void) => { action(); if (menu.current) menu.current.open = false; };
  return <nav className="org-current-topic" aria-label="Current topic">
    <span title={channel?.name}>#{channel?.name}</span><span aria-hidden="true">›</span>
    <details className="org-topic-menu" ref={menu}>
      <summary title={topic.name}><h1><span className="org-kind">{KIND_SYMBOL[topic.kind]}</span>-{topic.name}</h1>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
      <div className="org-topic-menu-options org-topic-card" role="group" aria-label="Topic details">
        <header><strong><span className="org-kind">{KIND_SYMBOL[topic.kind]}</span>-{topic.name}</strong>
          <small>{KIND_LABEL[topic.kind]}{channel ? ` · #${channel.name}` : ""}</small></header>
        <div className="org-topic-card-research" ref={researchSlot} />
        <div className="org-topic-card-actions">
          <button type="button" role="switch" aria-checked={subscribed} className="org-topic-card-row" onClick={onFollow}>
            <span className="org-account-mark" aria-hidden="true">♪</span><span>Follow topic</span><span className="org-topic-switch" aria-hidden="true" /></button>
          {onCopyLink && <button type="button" className="org-topic-card-row" onClick={() => choose(onCopyLink)}>
            <span className="org-account-mark" aria-hidden="true">⧉</span>Copy topic link</button>}
          {onSettings && <button type="button" className="org-topic-card-row" onClick={() => choose(onSettings)}>
            <span className="org-account-mark" aria-hidden="true">⚙{"\uFE0E"}</span>Topic settings</button>}
        </div>
      </div>
    </details>
  </nav>;
}
export const automaticModelAttempt = (model: string, through: number, _maximum: number, clientId = crypto.randomUUID()): ModelAttempt => ({
  client_id: clientId, models: [model], max_completion_tokens: null, context_message_limit: 50, through_sequence: through,
});

function NavigationSpend({ value, ready = true }: { value?: Spend; ready?: boolean }) {
  if (!ready) return <span className="org-tree-spend" aria-label="Loading confirmed spend">$…</span>;
  return <span className="org-tree-spend" title={`Confirmed provider spend. ${value?.unknown_calls ?? 0} unconfirmed calls; ${value?.external_runs ?? 0} bot runs with external accounting.`}>
    ${((value?.actual_microusd ?? 0) / 1000000).toFixed(2)}{Boolean(value?.unknown_calls || value?.external_runs) && <span aria-label="Additional unconfirmed or external charges">*</span>}</span>;
}

/** Mentions of you and replies to you, added up for a collapsed channel or a closed project. */
function ForYouSum({ mentions, replies }: { mentions: number; replies: number }) {
  if (!mentions && !replies) return null;
  const label = forYouTally(mentions, replies) + " for you";
  return <span className="org-for-you-sum" aria-label={label} title={label}>
    {!!mentions && <span className="org-mention-count" aria-hidden="true">@{mentions}</span>}
    {!!replies && <span className="org-reply-count" aria-hidden="true">↩{replies}</span>}</span>;
}

export function TopicNavigation({ hierarchy, organizationId = "", userId = "", usage, selected, canCreate, canManageOrganization, onSelect, onCreateChannel, onCreateTopic, onProjectSettings, onChannelSettings, onTopicSettings, reveal = 0 }: {
  organizationId?: string; userId?: string; usage?: NavigationUsage;
  /** A new value opens every collapsed channel and closed project that holds a mention of you or a reply to you, and focuses the first such topic. */
  reveal?: number;
  hierarchy: Hierarchy; selected: string | null; canCreate: boolean; canManageOrganization: boolean; onSelect: (id: string) => void;
  onCreateChannel: (projectId: string) => void; onCreateTopic: (channelId: string) => void;
  onProjectSettings: (projectId: string) => void; onChannelSettings: (channelId: string) => void; onTopicSettings: (topicId: string) => void;
}) {
  const [collapsedChannels, setCollapsedChannels] = useState<Set<string>>(() => new Set(readNavigation(userId, organizationId).collapsedChannels));
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(() => new Set(readNavigation(userId, organizationId).collapsedProjects));
  type Scope = { kind: keyof NavigationUsage; id: string; name: string };
  const [pointerScope, setPointerScope] = useState<Scope | null>(null), [focusScope, setFocusScope] = useState<Scope | null>(null);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null), held = useRef(false);
  const stopHold = () => { if (touchTimer.current) clearTimeout(touchTimer.current); touchTimer.current = null; };
  useEffect(() => () => { if (touchTimer.current) clearTimeout(touchTimer.current); }, []);
  const scope = pointerScope ?? focusScope;
  const revealSpend = (kind: Scope["kind"], id: string, name: string) => ({
    onPointerEnter: () => setPointerScope({ kind, id, name }), onPointerLeave: () => setPointerScope(null),
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(":focus-visible") || window.matchMedia("(hover: none)").matches) setFocusScope({ kind, id, name });
    }, onBlur: () => setFocusScope(null),
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      stopHold(); held.current = false;
      if (event.pointerType === "touch") {
        const element = event.currentTarget;
        touchTimer.current = setTimeout(() => { held.current = true; element.focus({ preventScroll: true }); setFocusScope({ kind, id, name }); }, 450);
      }
    }, onPointerUp: stopHold, onPointerCancel: () => { stopHold(); held.current = false; },
    onClickCapture: (event: React.MouseEvent) => { if (held.current) { event.preventDefault(); event.stopPropagation(); held.current = false; } },
    onKeyDown: () => { held.current = false; },
    onContextMenu: (event: React.MouseEvent) => { if (held.current) event.preventDefault(); },
    "aria-describedby": "org-spend-" + id,
  });
  const spend = (kind: Scope["kind"], id: string) => <span id={"org-spend-" + id} className="org-inline-spend" data-visible={scope?.kind === kind && scope.id === id}>
    <NavigationSpend ready={Boolean(usage)} value={usage?.[kind][id]} /></span>;
  useEffect(() => { saveNavigation(userId, organizationId, { collapsedChannels: [...collapsedChannels], collapsedProjects: [...collapsedProjects] }); }, [userId, organizationId, collapsedChannels, collapsedProjects]);
  const states = new Map(hierarchy.topic_state.map((state) => [state.topic_id, state]));
  const forYou = (topicIds: string[]) => topicIds.reduce((sum, id) => ({ mentions: sum.mentions + (states.get(id)?.unread_mention_count ?? 0),
    replies: sum.replies + (states.get(id)?.unread_reply_count ?? 0) }), { mentions: 0, replies: 0 });
  // Commits to wait before focusing: the reveal's own, then the one that opens the channels and projects.
  const tree = useRef<HTMLElement>(null), focusRevealed = useRef(0);
  useEffect(() => {
    if (!reveal) return;
    const holding = hierarchy.topics.filter(topic => { const sum = forYou([topic.id]); return sum.mentions + sum.replies > 0; });
    const channels = new Set(holding.map(topic => topic.channel_id));
    const projects = new Set(hierarchy.channels.filter(channel => channels.has(channel.id)).map(channel => channel.project_id));
    focusRevealed.current = holding.length ? 2 : 0;
    setCollapsedChannels(current => new Set([...current].filter(id => !channels.has(id))));
    setCollapsedProjects(current => new Set([...current].filter(id => !projects.has(id))));
  }, [reveal]);
  // After the channels and projects open, the first topic holding something for you takes focus.
  useEffect(() => {
    if (!focusRevealed.current || --focusRevealed.current) return;
    tree.current?.querySelector<HTMLElement>(".org-topic[data-for-you]")?.focus();
  });
  return <div className="org-navigation"><nav aria-label="Projects and channels" className="org-tree" ref={tree}>
    {hierarchy.projects.map((project, projectIndex) => {
      const channels = hierarchy.channels.filter((channel) => channel.project_id === project.id);
      const projectForYou = forYou(hierarchy.topics.filter(topic => channels.some(channel => channel.id === topic.channel_id)).map(topic => topic.id));
      const canWriteProject = canCreate || project.project_role === "owner";
      const canManageProject = canManageOrganization || project.project_role === "owner";
      return <details key={project.id} open={!collapsedProjects.has(project.id)} onToggle={(event) => {
        const open = event.currentTarget.open;
        setCollapsedProjects(current => { if (current.has(project.id) === !open) return current; const next = new Set(current); if (open) next.delete(project.id); else next.add(project.id); return next; });
      }} className={`org-project org-project-tone-${projectIndex % 6}`}>
      <summary title={project.name} {...revealSpend("projects", project.id, project.name)}><span className="org-tree-label">{project.name}</span>
        {collapsedProjects.has(project.id) && <ForYouSum {...projectForYou} />}{project.visibility === "private" && (project.project_role
        ? <span className="org-private-mark" aria-label="Private project" title="Private project · visible to its members and to organization owners and admins">· private</span>
        : <span className="org-private-mark org-admin-access" aria-label="Private project, visible to you as an organization owner or admin"
            title="Private project · you are not on its roster; you see it because you are an organization owner or admin">private · visible to you as admin</span>)}{spend("projects", project.id)}</summary>
      <span className="org-project-actions">{canWriteProject && <button type="button" className="org-tree-add" aria-label={`New channel in ${project.name}`}
        title={`New channel in ${project.name}`} onClick={() => onCreateChannel(project.id)}>+</button>}
        {canManageProject && <button type="button" className="org-tree-more" aria-label={`Settings for ${project.name}`} title={`Settings for ${project.name}`} onClick={() => onProjectSettings(project.id)}>⋯</button>}</span>
      {channels.map((channel, channelIndex) => {
        const topics = hierarchy.topics.filter((topic) => topic.channel_id === channel.id);
        const collapsed = collapsedChannels.has(channel.id);
        const channelForYou = forYou(topics.map(topic => topic.id));
        return <section key={channel.id} className={`org-channel org-tree-tone-${channelIndex % 4}`}>
        <div className="org-channel-heading"><button type="button" className="org-channel-name" title={`${collapsed ? "Expand" : "Collapse"} #${channel.name}`} {...revealSpend("channels", channel.id, "#" + channel.name)}
          aria-expanded={!collapsed} onClick={() => setCollapsedChannels((current) => {
            const next = new Set(current); if (next.has(channel.id)) next.delete(channel.id); else next.add(channel.id); return next;
          })}><span className="org-tree-label">#{channel.name}</span>{collapsed && <ForYouSum {...channelForYou} />}{spend("channels", channel.id)}</button>
          <span className="org-channel-actions">{canWriteProject && <button type="button" className="org-tree-add" aria-label={`New topic in #${channel.name}`}
            title={`New topic in #${channel.name}`} onClick={() => onCreateTopic(channel.id)}>+</button>}
            {canManageProject && <button type="button" className="org-tree-more" aria-label={`Settings for #${channel.name}`} title={`Settings for #${channel.name}`} onClick={() => onChannelSettings(channel.id)}>⋯</button>}</span></div>
        {!collapsed && topics.map((topic, topicIndex) => {
          const state = states.get(topic.id), mentions = state?.unread_mention_count ?? 0, replies = state?.unread_reply_count ?? 0;
          const mentionLabel = `${mentions} unread ${mentions === 1 ? "mention" : "mentions"} of you`, replyLabel = `${replies} unread ${replies === 1 ? "reply" : "replies"} to you`;
          return <div key={topic.id} className="org-topic-row"><button type="button" className={`org-topic org-tree-tone-${topicIndex % 4} ${state?.subscribed === false ? "org-unfollowed" : ""}`}
            aria-current={selected === topic.id ? "page" : undefined} title={`${KIND_LABEL[topic.kind]}: ${topic.name}`} {...revealSpend("topics", topic.id, KIND_SYMBOL[topic.kind] + "-" + topic.name)}
            data-for-you={mentions + replies || undefined} onClick={() => onSelect(topic.id)}>
            <span className="org-kind" aria-label={topic.kind + " topic"}>{KIND_SYMBOL[topic.kind]}</span><span className="org-topic-name">-{topic.name}</span>
            {!!mentions && <span className="org-mention-count" aria-label={mentionLabel} title={mentionLabel}>@{mentions}</span>}
            {!!replies && <span className="org-reply-count" aria-label={replyLabel} title={replyLabel}>↩{replies}</span>}
            {!!state?.unread_count && state.subscribed && <span className="org-unread" aria-label={`${state.unread_count} unread messages`}>{state.unread_count}</span>}
            {spend("topics", topic.id)}
          </button>{canManageProject && <button type="button" className="org-tree-more" aria-label={`Settings for ${KIND_SYMBOL[topic.kind]}-${topic.name}`}
            title={`Settings for ${KIND_SYMBOL[topic.kind]}-${topic.name}`} onClick={() => onTopicSettings(topic.id)}>⋯</button>}</div>;
        })}
        {!collapsed && !topics.length && <p className="org-tree-empty">No topics</p>}
      </section>;
      })}
      {!channels.length && <p className="org-tree-empty">No channels</p>}
    </details>;
    })}
  </nav></div>;
}

function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="org-dialog" aria-label={title} onCancel={onClose} onClose={onClose}>
    <header><h2>{title}</h2><button type="button" aria-label="Close dialog" onClick={onClose}>×</button></header>
    {children}
  </dialog>;
}

export function AccountMenu({ user, organization, organizations, canCreateOrganization, onSwitch, onAccount, onOrganization, onAdmin, onCreate, onKnowledge, onBots, onModels, onUsage, onSignOut, onShortcuts }: {
  user: Account; organization?: Organization; organizations: Organization[]; canCreateOrganization: boolean;
  onSwitch: (id: string) => void; onAccount: () => void; onOrganization: () => void; onAdmin: () => void; onCreate: () => void;
  onKnowledge: () => void; onModels: () => void; onUsage: () => void; onSignOut: () => void;
  onBots?: () => void;
  onShortcuts?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); menu.current?.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  const act = (action: () => void) => { setOpen(false); action(); };
  return <details className="org-account-menu" ref={menu} open={open}>
    <summary role="button" aria-label="Account menu" aria-expanded={open} onClick={(event) => { event.preventDefault(); setOpen(!open); }}>
      <span>{user.name}</span><span aria-hidden="true"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
        strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></span></summary>
    <div className="org-account-options">
      <header><strong>{user.name}</strong><small>{user.email}</small></header>
      <label className="org-org-selector"><span className="org-visually-hidden">Organization</span>
        <span className="org-account-mark" aria-hidden="true">⇅</span><select aria-label="Organization" value={organization?.id ?? ""}
        onChange={(event) => act(() => onSwitch(event.target.value))}>
        {!organization && <option value="">Choose organization</option>}
        {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select><span className="org-org-selector-arrow" aria-hidden="true">⌄</span></label>
      {/* Sections are separated by rules; each row leads with a mark, as topics lead with their kind. */}
      <section aria-label="Organization options">
        {organization && <button onClick={() => { if (onBots) act(onBots); }}><span className="org-account-mark" aria-hidden="true">◆</span>My bots</button>}
        {organization && <button onClick={() => act(onOrganization)}><span className="org-account-mark" aria-hidden="true">i</span>Information</button>}
        {organization && ["owner", "admin"].includes(organization.role) && <button onClick={() => act(onAdmin)}><span className="org-account-mark" aria-hidden="true">⚙{"\uFE0E"}</span>Administration</button>}
        {canCreateOrganization && <button onClick={() => act(onCreate)}><span className="org-account-mark" aria-hidden="true">+</span>New organization</button>}
      </section>
      <section aria-label="Model and usage options">
        <button disabled={!organization} onClick={() => act(onModels)}><span className="org-account-mark" aria-hidden="true">≡</span>Model capabilities</button>
        <button disabled={!organization} onClick={() => act(onUsage)}><span className="org-account-mark" aria-hidden="true">∿</span>Usage and energy</button>
      </section>
      <section aria-label="Account options"><button onClick={() => act(onAccount)}><span className="org-account-mark" aria-hidden="true">@</span>User information</button>
        {onShortcuts && <button onClick={() => act(onShortcuts)}><span className="org-account-mark" aria-hidden="true">⌘</span>Keyboard shortcuts <kbd>?</kbd></button>}
        <div className="org-account-signout"><button onClick={() => act(onSignOut)}><span className="org-account-mark" aria-hidden="true">→</span>Sign out</button>
          <a href="/licenses/Reasoning-NOTICE.txt" title="License notices">§ Licenses</a></div></section>
    </div>
  </details>;
}

function CreationDialog({ kind, hierarchy, organizationId, parentId, members, userId, canCreatePrivate, onClose, onCreate }: {
  kind: Creation; hierarchy: Hierarchy; organizationId: string; parentId?: string; members: Member[]; userId: string; canCreatePrivate: boolean; onClose: () => void;
  onCreate: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [parent, setParent] = useState(parentId ?? (kind === "channel" ? hierarchy.projects[0]?.id ?? "" : hierarchy.channels[0]?.id ?? ""));
  const [topicKind, setTopicKind] = useState<TopicKind>("alpha");
  const [allowedModels, setAllowedModels] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<OrganizationPrices | null>(null);
  const [agentTools, setAgentTools] = useState<ResearchTool[]>([...RESEARCH_TOOLS]);
  const [defaultModel, setDefaultModel] = useState("");
  const [defaultEffort, setDefaultEffort] = useState("");
  const [creationBots, setCreationBots] = useState<BotModel[]>([]);
  const creationCatalog = useMemo(() => withBotModels(catalog, creationBots), [catalog, creationBots]);
  const creationModels = [...allowedModels, ...creationBots.map(bot => bot.id)];
  const [knowledgeTools, setKnowledgeTools] = useState<KnowledgeTool[]>(["ledger", "bibliography", "journal", "workflows"]);
  const [privateProject, setPrivateProject] = useState(false);
  const [projectMembers, setProjectMembers] = useState<string[]>([userId]);
  const [projectOwner, setProjectOwner] = useState(userId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (kind !== "topic") return;
    const controller = new AbortController();
    void Promise.allSettled([
      sharedRequest<InferenceConfiguration>(organizationPath(organizationId) + "/inference-configuration", { maxAge: 2000, signal: controller.signal }).then(value => {
        if (!controller.signal.aborted) setAllowedModels(value.allowed_models);
        return value;
      }),
      sharedModelCatalog(organizationId, controller.signal),
    ]).then(([configuration, prices]) => {
      if (controller.signal.aborted) return;
      if (configuration.status === "rejected") { if (!aborted(configuration.reason)) setError(errorMessage(configuration.reason)); return; }
      const modelCatalog = prices.status === "fulfilled" ? prices.value : null;
      setAllowedModels(configuration.value.allowed_models); setCatalog(modelCatalog);
      setDefaultModel(current => current || modelOptionGroups(configuration.value.allowed_models, modelCatalog).recommended[0]
        || configuration.value.allowed_models[0] || "");
    });
    return () => controller.abort();
  }, [kind, organizationId]);
  useEffect(() => {
    if (kind !== "topic" || !parent) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>; setCreationBots([]);
    const refresh = async () => {
      try {
        const bots = await request<BotModel[]>(organizationPath(organizationId) + "/channels/" + encodeURIComponent(parent) + "/bot-models", {
          signal: controller.signal });
        if (!controller.signal.aborted) setCreationBots(current => unchanged(current, bots));
      } catch (cause) { if (!aborted(cause)) setError(errorMessage(cause)); }
      if (!controller.signal.aborted) timer = schedulePoll(refresh, 5000, controller.signal);
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [kind, parent, organizationId]);
  useEffect(() => {
    if (!defaultModel || defaultModel.startsWith("bot/") && !creationBots.some(bot => bot.id === defaultModel)) {
      setDefaultModel(allowedModels[0] ?? creationBots[0]?.id ?? ""); setDefaultEffort("");
    }
  }, [creationBots, allowedModels, defaultModel]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await onCreate({ name, ...(kind === "project" && privateProject ? { visibility: "private", member_ids: projectMembers, owner_id: projectOwner }
      : kind === "channel" ? { project_id: parent } : kind === "topic"
      ? { channel_id: parent, kind: topicKind, default_model: topicKind === "beta" && defaultModel ? defaultModel : null,
        default_effort: topicKind === "beta" && availableEfforts(creationCatalog, defaultModel).includes(defaultEffort) ? defaultEffort : null,
        knowledge_tools: topicKind === "beta" ? knowledgeTools : null, agent_tools: topicKind === "beta" ? agentTools : null } : {}) }); onClose(); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <Dialog title={"New " + kind} onClose={onClose}><form onSubmit={submit}>
    <label>{kind[0].toUpperCase() + kind.slice(1)} name<input required autoFocus maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
    {kind === "project" && canCreatePrivate && <label className="org-model-choice"><input type="checkbox" checked={privateProject} onChange={(event) => setPrivateProject(event.target.checked)} />Private project</label>}
    {kind === "project" && privateProject && <fieldset className="org-project-member-picker"><legend>Project members</legend>
      {members.map((member) => <label key={member.id}><input type="checkbox" checked={projectMembers.includes(member.id)} disabled={member.id === projectOwner}
        onChange={(event) => setProjectMembers((current) => event.target.checked ? [...current, member.id] : current.filter((id) => id !== member.id))} />{member.name}<small>{member.email}</small></label>)}
      <label>Project owner<select value={projectOwner} onChange={(event) => { setProjectOwner(event.target.value); setProjectMembers((current) => current.includes(event.target.value) ? current : [...current, event.target.value]); }}>
        {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
      <p className="org-help">Only selected members and organization owners and admins can see this project; owners and admins can also open its topics. Its owner can change this list later.</p>
    </fieldset>}
    {kind === "channel" && <label>Project<select value={parent} required onChange={(event) => setParent(event.target.value)}>
      {hierarchy.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
    </select></label>}
    {kind === "topic" && <>{!parentId && <label>Channel<select value={parent} required onChange={(event) => setParent(event.target.value)}>
      {hierarchy.channels.map((item) => <option key={item.id} value={item.id}>#{item.name}</option>)}
    </select></label>}<fieldset className="org-topic-kind"><legend>Topic type</legend>
      {(["alpha", "beta", "gamma"] as TopicKind[]).map((value) => <label key={value}>
        <input type="radio" name="org-topic-kind" value={value} checked={topicKind === value} onChange={() => {
          setTopicKind(value); if (value === "beta") setDefaultModel((current) => current || creationModels[0] || "");
        }} /><span aria-hidden="true">{KIND_SYMBOL[value]}</span><strong>{KIND_LABEL[value]}</strong>
      </label>)}</fieldset>{topicKind === "beta" && (creationModels.length ? <ModelPicker label="Model" models={creationModels} catalog={creationCatalog}
        value={defaultModel} onChange={setDefaultModel} effort={defaultEffort} onEffortChange={setDefaultEffort} disabled={busy} />
      : <p className="org-help">No models are enabled. An administrator can add one later.</p>)}
      {topicKind === "beta" && <details className="org-topic-tools"><summary><span>Tools</span><small>{agentTools.length === 6 ? "Standard" : `${agentTools.length} enabled`}</small></summary>
        {RESEARCH_TOOLS.map((tool) => <label className="org-model-choice" key={tool}>
          <input type="checkbox" checked={agentTools.includes(tool)} onChange={(event) => setAgentTools((current) => event.target.checked ? [...current, tool] : current.filter((item) => item !== tool))} />{TOOL_LABELS[tool]}
        </label>)}
        <details><summary>Knowledge sources</summary>
        {(["ledger", "bibliography", "journal", "workflows"] as KnowledgeTool[]).map((tool) => <label className="org-model-choice" key={tool}>
          <input type="checkbox" checked={knowledgeTools.includes(tool)} onChange={(event) => setKnowledgeTools((current) => event.target.checked ? [...current, tool] : current.filter((item) => item !== tool))} />
          {tool === "journal" ? "Research journal" : tool === "workflows" ? "Workflows" : tool[0].toUpperCase() + tool.slice(1)}
        </label>)}</details></details>}</>}
    {error && <p role="alert" className="org-error">{error}</p>}
    <button className="org-primary" disabled={busy || (kind === "topic" && topicKind === "beta" && allowedModels.length > 0 && !defaultModel)}>{busy ? "Creating…" : "Create " + kind}</button>
  </form></Dialog>;
}

type DeletionPlan = { name: string; counts: Record<string, number>; active: Record<string, number>; can_delete: boolean; plan_token: string;
  blockers?: { kind: string; id: string; topic_id: string; status: string; action: string }[] };

function DeletionControl({ organizationId, kind, entityId, onDeleted }: {
  organizationId: string; kind: "project" | "channel" | "topic"; entityId: string; onDeleted: () => void;
}) {
  const [plan, setPlan] = useState<DeletionPlan | null>(null), [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const root = organizationPath(organizationId) + "/" + kind + "s/" + encodeURIComponent(entityId);
  const inspect = async () => {
    setBusy(true); setError(""); setConfirmation("");
    try { setPlan(await request<DeletionPlan>(root + "/deletion")); }
    catch (cause) { setError(errorMessage(cause)); } finally { setBusy(false); }
  };
  return <section className="org-delete-control">
    {!plan ? <button type="button" className="org-danger" disabled={busy} onClick={() => void inspect()}>{busy ? "Checking activity…" : "Delete " + kind}</button>
      : <form onSubmit={(event) => { event.preventDefault(); if (confirmation !== plan.name) return;
        setBusy(true); setError("");
        void request(root, { method: "DELETE", body: { confirmation, plan_token: plan.plan_token, stop_active: true } })
          .then(onDeleted).catch((cause) => { setError(errorMessage(cause)); }).finally(() => setBusy(false));
      }}><h3>Delete {plan.name}?</h3>
        <p>This removes {Object.entries(plan.counts).filter(([, count]) => count > 0).map(([label, count]) => `${count} ${count === 1 ? label.replace(/s$/, "") : label.replace("_", " ")}`).join(", ")}
          {Object.values(plan.counts).some((count) => count > 0) ? "." : "this " + kind + "."} Bot access is revoked. Billing and audit records are retained.</p>
        {!plan.can_delete && <p role="status">Active work will be stopped and pending approvals revoked. Unknown charges and execution receipts remain retained; external work may take time to stop.</p>}
        <label><span>Type <strong>{plan.name}</strong> to confirm</span><input aria-label="Deletion confirmation" autoComplete="off" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        <div className="org-delete-actions"><button type="submit" className="org-danger" disabled={busy || confirmation !== plan.name}>{busy ? "Deleting…" : "Delete " + kind}</button>
          <button type="button" disabled={busy} onClick={() => void inspect()}>Refresh counts</button><button type="button" disabled={busy} onClick={() => { setPlan(null); setError(""); }}>Cancel</button></div>
      </form>}
    {error && <p role="alert" className="org-error">{error}</p>}
  </section>;
}

function ProjectSettingsDialog({ organizationId, project, members, canDelete, onClose, onChanged }: {
  organizationId: string; project: Project; members: Member[]; canDelete: boolean; onClose: () => void; onChanged: () => void;
}) {
  const [name, setName] = useState(project.name), [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [candidate, setCandidate] = useState(""), [candidateRole, setCandidateRole] = useState<"owner" | "member">("member");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const root = organizationPath(organizationId) + "/projects/" + encodeURIComponent(project.id);
  const reload = useCallback(async () => {
    if (project.visibility !== "private") return;
    setProjectMembers(await request<ProjectMember[]>(root + "/members"));
  }, [project.visibility, root]);
  useEffect(() => { void reload().catch((cause) => setError(errorMessage(cause))); }, [reload]);
  const action = async (work: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await work(); onChanged(); await reload(); } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) { onChanged(); onClose(); } else setError(errorMessage(cause));
    } finally { setBusy(false); }
  };
  const available = members.filter((member) => !projectMembers.some((item) => item.id === member.id));
  // Organization owners and admins see and can open every private project, whether or not they are on its roster.
  const administrators = project.visibility === "private"
    ? members.filter((member) => ["owner", "admin"].includes(member.role) && !projectMembers.some((item) => item.id === member.id)) : [];
  return <Dialog title="Project settings" onClose={onClose}>
    {error && <p role="alert" className="org-error">{error}</p>}
    <form onSubmit={(event) => { event.preventDefault(); void action(() => request(root, { method: "PATCH", body: { name } })); }}>
      <label>Project name<input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <button disabled={busy || name === project.name}>Save name</button>
    </form>
    <p className="org-help">{project.visibility === "private" ? "Private · visible to this roster and to organization owners and admins, who can also open its topics." : "Organization project · visible to every organization member."}</p>
    {project.visibility === "private" && <section className="org-project-members"><h3>Members</h3>
      {!!available.length && <form onSubmit={(event) => { event.preventDefault(); if (!candidate) return; void action(async () => {
        await request(root + "/members/" + encodeURIComponent(candidate), { method: "PUT", body: { role: candidateRole } }); setCandidate("");
      }); }}><label>Add member<select required value={candidate} onChange={(event) => setCandidate(event.target.value)}><option value="">Choose a person</option>
        {available.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.email}</option>)}</select></label>
        <label>Project role<select value={candidateRole} onChange={(event) => setCandidateRole(event.target.value as "owner" | "member")}><option value="member">Member</option><option value="owner">Owner</option></select></label>
        <button disabled={busy || !candidate}>Add</button></form>}
      <ul className="org-admin-list">{projectMembers.map((member) => <li key={member.id}><div><strong>{member.name}</strong><small>{member.email}</small></div>
        <select aria-label={`Project role for ${member.name}`} value={member.role} disabled={busy} onChange={(event) => void action(() => request(root + "/members/" + member.id, { method: "PUT", body: { role: event.target.value } }))}>
          <option value="owner">Owner</option><option value="member">Member</option></select>
        <button disabled={busy} onClick={() => { if (window.confirm(`Remove ${member.name} from ${project.name}?`)) void action(() => request(root + "/members/" + member.id, { method: "DELETE" })); }}>Remove</button>
      </li>)}</ul>
      {!!administrators.length && <p className="org-help org-project-admins">Also visible through their organization role: {administrators.map(member =>
        `${member.name} (${member.role})`).join(", ")}.</p>}
    </section>}
    {canDelete && <DeletionControl organizationId={organizationId} kind="project" entityId={project.id} onDeleted={() => { onChanged(); onClose(); }} />}
  </Dialog>;
}

function ChannelSettingsDialog({ organizationId, channel, onClose, onChanged }: {
  organizationId: string; channel: Channel; onClose: () => void; onChanged: () => void;
}) {
  const [name, setName] = useState(channel.name), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <Dialog title="Channel settings" onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); setBusy(true); setError("");
    void request(organizationPath(organizationId) + "/channels/" + encodeURIComponent(channel.id), { method: "PATCH", body: { name } })
      .then(() => { onChanged(); onClose(); }).catch((cause) => setError(errorMessage(cause))).finally(() => setBusy(false));
  }}><label>Channel name<input required autoFocus maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
    {error && <p role="alert" className="org-error">{error}</p>}<button disabled={busy || name === channel.name}>Save name</button></form>
    <DeletionControl organizationId={organizationId} kind="channel" entityId={channel.id} onDeleted={() => { onChanged(); onClose(); }} /></Dialog>;
}

function TopicRenameControl({ organizationId, topic, onChanged }: { organizationId: string; topic: Topic; onChanged: () => void }) {
  const [name, setName] = useState(topic.name), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <form onSubmit={(event) => { event.preventDefault(); setBusy(true); setError("");
    void request(topicPath(organizationId, topic.id), { method: "PATCH", body: { name } })
      .then(onChanged).catch(cause => setError(errorMessage(cause))).finally(() => setBusy(false));
  }}><label>Topic name<input required maxLength={200} value={name} onChange={event => setName(event.target.value)} /></label>
    {error && <p role="alert" className="org-error">{error}</p>}<button disabled={busy || name === topic.name}>Save name</button></form>;
}

type CredentialSource = { organization: Organization; key: KeyMetadata };

function OrganizationCreationDialog({ organizations, onClose, onCreate }: {
  organizations: Organization[]; onClose: () => void; onCreate: (body: Record<string, unknown>) => Promise<void>;
}) {
  const administrators = organizations.filter((item) => ["owner", "admin"].includes(item.role));
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"new" | "reuse" | "none">("new");
  const [label, setLabel] = useState("Primary");
  const [key, setKey] = useState("");
  const [sources, setSources] = useState<CredentialSource[]>([]);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void Promise.all(administrators.map(async (organization) => {
      const root = organizationPath(organization.id);
      const keys = await request<KeyMetadata[]>(root + "/provider-keys");
      return keys.filter((item) => item.disabled_at === null).map((item) => ({ organization, key: item }));
    })).then((groups) => {
      if (!alive) return;
      const available = groups.flat(); setSources(available);
      if (available[0]) {
        setSource(available[0].organization.id + ":" + available[0].key.id);
      }
    }).catch((cause) => { if (alive) setError(errorMessage(cause)); });
    return () => { alive = false; };
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      let body: Record<string, unknown> = { name, credential_mode: mode };
      if (mode === "new") body = { ...body, key_label: label, key };
      if (mode === "reuse") {
        const [source_organization_id, source_key_id] = source.split(":");
        body = { ...body, source_organization_id, source_key_id };
      }
      await onCreate(body); onClose();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <Dialog title="New organization" onClose={onClose}><form onSubmit={submit}>
    <label>Organization name<input required autoFocus maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
    <label>AI access<select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
      <option value="new">Use a fresh OpenRouter key (recommended)</option>
      <option value="reuse" disabled={!sources.length}>Explicitly reuse an organization key</option>
      <option value="none">Set up AI later</option>
    </select></label>
    {mode === "new" && <div className="org-credential-choice">
      <p className="org-help">Create a separate upstream key for clear billing and revocation boundaries.</p>
      <label>Key label<input required maxLength={200} value={label} onChange={(event) => setLabel(event.target.value)} /></label>
      <label>OpenRouter API key<input required type="password" minLength={8} maxLength={4096} autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} /></label>
      <p className="org-help">This key can use any available OpenRouter model or router, subject to its upstream restrictions and daily key limit.</p>
    </div>}
    {mode === "reuse" && <div className="org-credential-choice"><p className="org-help">This shares the selected OpenRouter key and its provider spending allowance with another organization.</p>
      <label>Existing key<select required value={source} onChange={(event) => setSource(event.target.value)}>
        {sources.map((item) => <option key={item.organization.id + item.key.id} value={item.organization.id + ":" + item.key.id}>
          {item.organization.name} · {item.key.label} · {item.key.fingerprint}
        </option>)}
      </select></label></div>}
    {mode === "none" && <p className="org-help">The organization starts without provider credentials.</p>}
    {error && <p role="alert" className="org-error">{error}</p>}
    <button className="org-primary" disabled={busy || (mode === "reuse" && !source)}>{busy ? "Creating…" : "Create organization"}</button>
  </form></Dialog>;
}

/** Memoized: composer edits re-render the conversation, but leave the reply picker untouched unless its props change. */
export const BetaModelMenu = React.memo(function BetaModelMenu({ configuration, catalog, selected, tools, disabled, error, onSelect, effort = "", onEffortChange, openSignal }: {
  configuration: Pick<InferenceConfiguration, "allowed_models"> | null; catalog: OrganizationPrices | null; selected: string; disabled: boolean;
  tools: KnowledgeTool[]; error: string; onSelect: (model: string) => void;
  effort?: string; onEffortChange?: (effort: string) => void;
  /** Opens the list on each new value. */
  openSignal?: number;
}) {
  const maximum = catalogModel(catalog, selected)?.max_completion_tokens ?? 8192;
  const sourceLabels = tools.map((tool) => tool === "journal" ? "journal" : tool === "workflows" ? "workflows" : tool);
  return <ModelPicker label="Choose reply model" models={configuration?.allowed_models ?? []} catalog={catalog} value={selected}
    onChange={onSelect} effort={effort} onEffortChange={onEffortChange} disabled={disabled} openSignal={openSignal}>
      {error && <p className="org-error">{error}</p>}
      {!configuration && !error && <p role="status">Loading models…</p>}
      {configuration && !configuration.allowed_models.length && <p>No models are enabled for this organization.</p>}
      <section className="org-context-summary"><strong>Context</strong>
        <p>Cited memory + token-budgeted recent conversation · {sourceLabels.length ? sourceLabels.join(", ") : "conversation only"}</p>
        {selected && <p>No application output-token cap · provider capacity {compactTokens(maximum)} tokens · research continues within authorized budgets</p>}
        <details><summary>Details</summary><p>The selected model receives this topic through your new message, research memory, and granted sources. Tools can recover earlier context. Inspect context in research settings for the exact input.</p></details>
      </section>
  </ModelPicker>;
});

/** People shown in the panel: online people, people with bots, and anyone in `keep` (direct-conversation partners). */
export function peopleWithBots(presence: Presence | null, keep: ReadonlySet<string> = new Set()) {
  return (presence?.humans ?? []).map(person => ({ ...person,
    bots: (presence?.bots ?? []).filter(bot => bot.owner_user_id === person.id),
  })).filter(person => person.online || person.bots.length > 0 || keep.has(person.id));
}

function PresenceSidebar({ organizationId, open, onClose, onAuthLost, userId, onMessage, conversations = [], selectedConversation = null,
  members = [], canStartDirect = false }: {
  organizationId: string; open: boolean; onClose: () => void; onAuthLost: () => void;
  userId?: string; onMessage?: (userId: string) => void;
  /** The People list is the direct-message inbox: conversation partners come first, with their unread counts. */
  conversations?: DirectConversation[]; selectedConversation?: string | null;
  members?: Pick<Member, "id" | "name">[]; canStartDirect?: boolean;
}) {
  const [presence, setPresence] = useState<Presence | null>(null);
  const [reviewBot, setReviewBot] = useState<Presence["bots"][number] | null>(null);
  const [picking, setPicking] = useState(false);
  const approvals = useBotApprovals(organizationId, open, onAuthLost);
  useEffect(() => { setReviewBot(null); setPicking(false); }, [organizationId, open]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try { setPresence(await request<Presence>(organizationPath(organizationId) + "/presence", { signal: controller.signal })); }
      catch (cause) { if (!aborted(cause) && cause instanceof ApiError && cause.status === 401) onAuthLost(); }
      if (!controller.signal.aborted) timer = schedulePoll(poll, 3000, controller.signal);
    };
    void poll(); return () => { controller.abort(); clearTimeout(timer); };
  }, [organizationId, open, onAuthLost]);
  if (!open) return null;
  // Conversations with your own bots belong to the bot rows; the rest make People the inbox.
  const botConversations = new Map(conversations.filter(item => item.other_user.kind === "bot").map(item => [item.other_user.id, item]));
  const humanConversations = conversations.filter(item => item.other_user.kind !== "bot");
  // A partner who left the organization is no longer in presence; their conversation still lists them, offline.
  const people = presence ? peopleInbox(peopleWithBots(presence, new Set(humanConversations.map(item => item.other_user.id))), humanConversations,
    conversation => ({ id: conversation.other_user.id, name: conversation.other_user.name, email: "", role: "member" as const,
      online: false, last_seen_at: null, bots: [] })) : [];
  const connected = (presence?.humans.filter(person => person.online).length ?? 0) + (presence?.bots.filter(bot => bot.online).length ?? 0);
  // Online people, then bots, then offline people; within each group conversation partners keep the inbox order.
  const personRow = (person: (typeof people)[number]) => {
    const unread = person.conversation ? directUnread(person.conversation) : 0;
    return <div className={"org-presence-row" + (unread ? " org-presence-has-unread" : "")} key={person.id} data-person-id={person.id}>
      <strong title={person.role}>{onMessage && person.id !== userId && (canStartDirect || person.conversation) ? <button type="button" className="org-presence-message"
        aria-current={person.conversation && person.conversation.id === selectedConversation ? "page" : undefined}
        title={person.conversation ? `Direct messages with ${person.name}` : `Send ${person.name} a direct message`} onClick={() => onMessage(person.id)}>{person.name}</button> : person.name}</strong>
      {person.conversation && <DirectMessageMarks conversation={person.conversation} />}<i aria-label={person.online ? "online" : "offline"} /></div>;
  };
  // A bot shows its owner's first name; the full owner, engine, status and models appear on hover or keyboard focus.
  // Your own bots open a private conversation, like a person. One mark at the row's end: a pending approval first,
  // then unread replies, then the working dot.
  const botRow = (bot: Presence["bots"][number], owner: string) => {
    const pending = approvals.rows.filter(row => row.bot_id === bot.id).length;
    const own = Boolean(onMessage) && bot.owner_user_id === userId, conversation = botConversations.get(bot.id);
    const unread = conversation ? directUnread(conversation) : 0;
    const activity = bot.activity?.replaceAll("_", " ");
    const status = bot.online ? "Online · " + (activity ?? "idle")
      : "Offline" + (bot.last_seen_at ? " · last seen " + new Date(bot.last_seen_at * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");
    return <div className={"org-presence-row org-bot-row" + (bot.online ? "" : " org-bot-offline") + (own ? " org-bot-own" : "") + (unread ? " org-presence-has-unread" : "")}
      key={bot.id} data-bot-id={bot.id} data-owner-id={bot.owner_user_id}
      tabIndex={pending || own ? undefined : 0} aria-describedby={"org-bot-hover-" + bot.id}>
      <strong>{own ? <button type="button" className="org-presence-message" aria-current={conversation && conversation.id === selectedConversation ? "page" : undefined}
        title={`Direct messages with ${bot.name}`} onClick={() => onMessage!(bot.id)}>{bot.name}</button>
        : pending ? <button type="button" className="org-bot-review-name" onClick={() => setReviewBot(bot)}>{bot.name}</button> : bot.name}</strong>
      <span className="org-bot-owner">· {owner.split(/\s+/)[0]}</span>
      {pending ? <button type="button" className="org-bot-approval-indicator" aria-label={`Review ${pending} pending requests from ${bot.name}`}
        title="Approval needed" onClick={() => setReviewBot(bot)}>!</button>
        : unread > 0 ? <span className="org-unread" aria-label={`${unread} unread messages from ${bot.name}`}>{unread}</span>
          : <i className={bot.activity ? "org-bot-thinking" : ""} aria-label={activity ?? (bot.online ? "online" : "offline")} />}
      <div className="org-bot-hover" role="tooltip" id={"org-bot-hover-" + bot.id}>
        <span className="org-bot-hover-title"><strong>{bot.name}</strong> · {bot.engine === "claude" ? "Claude Code" : bot.engine === "codex" ? "Codex" : "Bot"}</span>
        <span>{owner}’s bot</span><span className={activity ? "org-bot-hover-active" : undefined}>{status}</span>
        {!!bot.models?.length && <span>{bot.models.join(", ")}</span>}{bot.developer && <span>Developer tools</span>}
        {own && <span className="org-bot-hover-action">Click to message</span>}</div></div>;
  };
  const onlinePeople = people.filter(person => person.online);
  const groups = [
    { key: "online", label: `Online · ${onlinePeople.length}`, rows: onlinePeople.map(personRow) },
    { key: "bots", label: "Bots", rows: people.flatMap(person => person.bots.map(bot => botRow(bot, person.name))) },
    { key: "offline", label: "Offline", rows: people.filter(person => !person.online).map(personRow) },
  ];
  return <aside className="org-presence" aria-label="Online people and bots"><header><div><strong>People</strong><small>{connected} connected</small></div>
    <span className="org-presence-actions">{onMessage && canStartDirect && <NewDirectMessageButton open={picking} onToggle={() => setPicking(value => !value)} />}
      <button aria-label="Collapse online sidebar" onClick={onClose}><HeaderIcon name="close" /></button></span></header>
    {picking && onMessage && userId && <DirectMessagePicker members={members} userId={userId} onStart={onMessage} onClose={() => setPicking(false)} />}
    {!presence && <p role="status">Checking presence…</p>}
    {groups.map(group => group.rows.length > 0 && <section key={group.key} className={"org-presence-group org-presence-" + group.key} aria-labelledby={"org-presence-" + group.key}>
      <h2 id={"org-presence-" + group.key}>{group.label}</h2>{group.rows}</section>)}
    {presence && !people.length && <p className="org-help">No active connections.</p>}
    {approvals.error && <p className="org-error" role="alert">Approvals: {approvals.error}</p>}
    {reviewBot && <BotApprovalDialog key={organizationId + reviewBot.id} organizationId={organizationId}
      bot={presence?.bots.find(bot => bot.id === reviewBot.id) ?? reviewBot} rows={approvals.rows.filter(row => row.bot_id === reviewBot.id)}
      onClose={() => setReviewBot(null)} onDecided={id => { approvals.remove(id); approvals.refresh(); }} />}
  </aside>;
}

function Conversation({ organizationId, topic, members, user, canWrite, canManage, draft, updateDraft, files, changeFiles, anchor, focus, onLinkSeen, referenceTargets = [], menuTarget = null, onPreference, onForked, onAuthLost, modelAttempt, onModelAttempt, computeAttempt, onComputeAttempt, workflowAttempt, onWorkflowAttempt, workflowExecutionAttempt, onWorkflowExecutionAttempt, sideChat = false, onCloseSideChat, onOpenSideChat, readThrough = 0 }: {
  organizationId: string; topic: Topic; members: Member[]; user: Account; canWrite: boolean; canManage: boolean;
  draft: Draft; updateDraft: (draft: Draft) => void; anchor: number | null;
  /** Files waiting to be sent with this topic's draft; `changeFiles` always changes this topic's, even after a switch. */
  files: PendingFile[]; changeFiles: (change: (files: PendingFile[]) => PendingFile[]) => void;
  /** A linked message: the conversation opens around it, scrolls to it and highlights it. */
  focus?: string;
  /** Called once a linked message has been shown, so the address can drop the link. */
  onLinkSeen?: (messageId: string) => void;
  /** The topic details card in the top bar, where research items appear. */
  menuTarget?: HTMLElement | null;
  /** Topics and projects the writer can reference with `#`. */
  referenceTargets?: ReferenceCandidate[];
  onPreference: () => void; onAuthLost: () => void;
  onForked: (topicId: string) => void;
  modelAttempt?: PendingModelAttempt; onModelAttempt: (attempt?: PendingModelAttempt) => void;
  computeAttempt?: ComputeAttempt; onComputeAttempt: (attempt?: ComputeAttempt) => void;
  workflowAttempt?: WorkflowAttempt; onWorkflowAttempt: (attempt?: WorkflowAttempt) => void;
  workflowExecutionAttempt?: WorkflowExecutionAttempt; onWorkflowExecutionAttempt: (attempt?: WorkflowExecutionAttempt) => void;
  /** Whether your private side chat is open beside this AI chat. */
  sideChat?: boolean; onCloseSideChat?: () => void; onOpenSideChat?: () => void;
  /** The topic's read position, from the topic list. */
  readThrough?: number;
}) {
  // A recent visit's messages and cursors render at once; the poll then fetches only what changed.
  const snapshotKey = anchor === null && !focus ? `${user.id}/${organizationId}/${topic.id}` : "";
  const [snapshot] = useState(() => snapshotKey ? readTopicSnapshot(snapshotKey) : undefined);
  const [messages, setMessages] = useState<Message[]>(snapshot?.messages ?? []);
  const [loading, setLoading] = useState(!snapshot);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [older, setOlder] = useState(snapshot?.older ?? true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [atBottom, setAtBottom] = useState(anchor === null && !focus);
  const [mention, setMention] = useState<MentionQuery | null>(null);
  const [reference, setReference] = useState<MentionQuery | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [focusMissing, setFocusMissing] = useState(false);
  const focusState = useRef<"pending" | "found" | "missing">(focus ? "pending" : "missing");
  const pendingScroll = useRef<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [topicBots, setTopicBots] = useState<Pick<Member, "id" | "name">[]>([]);
  const [inferenceConfiguration, setInferenceConfiguration] = useState<InferenceConfiguration | null>(null);
  const [modelCatalog, setModelCatalog] = useState<OrganizationPrices | null>(null);
  const [botModels, setBotModels] = useState<BotModel[]>([]);
  const [texOpen, setTexOpen] = useState(false);
  const attachmentControl = useRef<HTMLSpanElement>(null);
  useTopicCommand(topic.id, command => {
    if (command === "tex" && canWrite) setTexOpen(true);
    if (command === "attach" && canWrite) attachmentControl.current?.querySelector<HTMLButtonElement>("button")?.click();
  });
  const replyCatalog = useMemo(() => withBotModels(modelCatalog, botModels), [modelCatalog, botModels]);
  const replyConfiguration = useMemo(() => inferenceConfiguration || botModels.length ? {
    allowed_models: [...(inferenceConfiguration?.allowed_models ?? []), ...botModels.map(model => model.id)],
  } : null, [inferenceConfiguration, botModels]);
  const botNames = useMemo(() => Object.fromEntries(topicBots.map(bot => [bot.id, bot.name])), [topicBots]);
  const modelStorageKey = `reasoning-model:${user.id}:${organizationId}:${topic.id}`;
  const [selectedModel, setSelectedModel] = useState(() => {
    try { return localStorage.getItem(modelStorageKey) ?? topic.default_model ?? ""; }
    catch { return topic.default_model ?? ""; }
  });
  const effortKey = `reasoning-effort:${user.id}:${organizationId}:${topic.id}:${selectedModel}`;
  const [effort, setEffort] = useState("");
  useEffect(() => { const initial = selectedModel === topic.default_model ? topic.default_effort ?? "" : "";
    try { setEffort(localStorage.getItem(effortKey) ?? initial); } catch { setEffort(initial); } }, [effortKey, topic.default_effort, topic.default_model]);
  const chooseEffort = useCallback((value: string) => { setEffort(value); try { localStorage.setItem(effortKey, value); } catch { /* Optional storage. */ } }, [effortKey]);
  const selectedEffort = availableEfforts(replyCatalog, selectedModel).includes(effort) ? effort : null;
  const [promptRevision, setPromptRevision] = useState(0);
  useEffect(() => { try { if (selectedModel) localStorage.setItem(modelStorageKey, selectedModel); } catch { /* Storage is optional. */ } }, [modelStorageKey, selectedModel]);
  const [modelError, setModelError] = useState("");
  // A reply model that is no longer allowed stays named, and unselected, until someone chooses another.
  const [lostModel, setLostModel] = useState<string | null>(null);
  const replyChoice = useRef({ selectedModel, lostModel });
  replyChoice.current = { selectedModel, lostModel };
  // Each increment opens the reply model list.
  const [pickModel, setPickModel] = useState(0);
  const chooseReplyModel = useCallback((model: string) => { setSelectedModel(model); setLostModel(null); }, []);
  const [goalDraft, setGoalDraft] = useState<string | null>(null);
  const [composerTools, setComposerTools] = useState<HTMLDivElement | null>(null);
  // In the message box, right of the text: the topic's start, resume or stop button. Under it, beside the model: the ⓘ.
  const [composerButton, setComposerButton] = useState<HTMLDivElement | null>(null);
  const [capabilitiesSlot, setCapabilitiesSlot] = useState<HTMLSpanElement | null>(null);
  const [workflowActivity, setWorkflowActivity] = useState<TopicActivity[]>([]), [computeActivity, setComputeActivity] = useState<TopicActivity[]>([]);
  const [betaActivity, setBetaActivity] = useState<TopicActivity[]>([]);
  const [botActivity, setBotActivity] = useState<TopicActivity[]>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null), mirror = useRef<HTMLDivElement>(null);
  const cursor = useRef(snapshot?.cursor ?? 0);
  const editCursor = useRef(snapshot?.editCursor ?? 0);
  const retained = useRef({ messages, older, loading, failed: false });
  const revalidated = useRef(!snapshot);
  retained.current = { ...retained.current, messages, older, loading };
  useEffect(() => () => {
    const { messages, older, loading, failed } = retained.current;
    if (snapshotKey) rememberTopicSnapshot(snapshotKey, loading || failed || !cursor.current ? null
      : { messages, older, cursor: cursor.current, editCursor: editCursor.current });
  }, [snapshotKey]);
  const acknowledged = useRef(0);
  // After "Mark unread from here" the open topic stops marking itself read until you leave it; the divider shows where.
  const holdRead = useRef(false), [unreadFrom, setUnreadFrom] = useState<number | null>(null);
  const alive = useRef(true);
  const bottom = useRef(anchor === null && !focus);
  const currentDraft = useRef(draft);
  currentDraft.current = draft;
  const root = topicPath(organizationId, topic.id);
  const [threadFor, setThreadFor] = useState<string | null>(null);
  // Model replies start folded to their summary line; these are the ones opened here.
  const [replyOpen, toggleReply] = useOpenReplies();
  const unseen = useUnseenMessages(messages, atBottom, user.id);
  // Mentions of you and replies to you that were waiting when the topic opened, up to its newest message then. The topic
  // still opens at its end and is read there, so a bar at its top says what is for you and steps to each; the bar and
  // the messages' tags stay until the bar is closed.
  const [openedRead] = useState(readThrough);
  const [openedThrough, setOpenedThrough] = useState<number | null>(null);
  const forYou = useMemo(() => openedThrough === null ? [] : forYouItems(messages, user.id, openedRead, openedThrough),
    [messages, user.id, openedRead, openedThrough]);
  const [forYouAt, setForYouAt] = useState(-1), [forYouClosed, setForYouClosed] = useState(false), [forYouSaid, setForYouSaid] = useState("");
  const forYouShown = !forYouClosed && forYou.length > 0;
  const forYouKey = forYouShown ? forYou.map(item => item.id).join(",") + "@" + forYouAt : "";
  const forYouNow = useRef({ items: forYou, at: forYouAt, shown: forYouShown });
  forYouNow.current = { items: forYou, at: forYouAt, shown: forYouShown };
  const stepForYou = useRef((_delta: number) => {});
  // Choosing or cancelling a reply target starts a fresh attempt, so a retry never changes what a sent message answers.
  const startReply = useRef((_id: string) => {});
  startReply.current = (id: string) => {
    updateDraft({ ...currentDraft.current, replyTo: id, clientId: crypto.randomUUID(), attempted: false });
    requestAnimationFrame(() => textarea.current?.focus());
  };
  const cancelReply = () => updateDraft({ ...currentDraft.current, replyTo: undefined, clientId: crypto.randomUUID(), attempted: false });
  const replyOriginal = draft.replyTo ? messages.find(message => message.id === draft.replyTo) : undefined;
  // Thread mode: the next message joins a running model reply. Leaving it keeps the text for a new question.
  const [betaRuns, setBetaRuns] = useState<ModelRun[]>([]), [addNotice, setAddNotice] = useState("");
  const threads = useMemo(() => replyThreads(betaRuns), [betaRuns]);
  // The beta conversation's Stop for a reply, so the Thread view stops replies the same way its cards do.
  const stopReply = useRef<((rootRun: string) => Promise<void>) | undefined>(undefined);
  // The running reply, by its root run, that the Thread view's box adds to; it ends with the reply.
  const [threadAdding, setThreadAdding] = useState<string>();
  const threadAddTo = threadAdding ? threads.find(thread => thread.root.id === threadAdding && thread.active) : undefined;
  const startAdding = useRef((_root: string) => {});
  startAdding.current = (rootRun: string) => {
    updateDraft({ ...currentDraft.current, addTo: rootRun, replyTo: undefined, clientId: crypto.randomUUID(), attempted: false });
    setAddNotice("");
    requestAnimationFrame(() => textarea.current?.focus());
  };
  const onAddTo = useCallback((rootRun: string) => startAdding.current(rootRun), []);
  const cancelAdding = () => updateDraft({ ...currentDraft.current, addTo: undefined, clientId: crypto.randomUUID(), attempted: false });
  const adding = topic.kind === "beta" && draft.addTo ? threads.find(thread => thread.root.id === draft.addTo) : undefined;
  useEffect(() => {
    if (!adding || adding.active) return;
    updateDraft({ ...currentDraft.current, addTo: undefined, clientId: crypto.randomUUID(), attempted: false });
    setAddNotice(`${modelName(adding.root.model)}'s reply finished. Your message will be sent as a new question.`);
  }, [adding?.active]);
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const refreshBots = async () => {
      try {
        const value = await request<Pick<Member, "id" | "name">[]>(root + "/bots", { signal: controller.signal });
        if (!controller.signal.aborted) setTopicBots(current => unchanged(current, value));
      } catch { if (!controller.signal.aborted) setTopicBots([]); }
      if (!controller.signal.aborted) timer = schedulePoll(refreshBots, 10000, controller.signal);
    };
    void refreshBots();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [root]);
  useEffect(() => {
    if (!viewport.current) return;
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      if (bottom.current && !document.querySelector(".chat-action-menu") && !window.getSelection()?.toString())
        frame = requestAnimationFrame(() => {
          if (viewport.current && !document.querySelector(".chat-action-menu") && !window.getSelection()?.toString())
            viewport.current.scrollTop = viewport.current.scrollHeight;
        });
    });
    observer.observe(viewport.current, { childList: true, characterData: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [topic.kind]);
  useEffect(() => {
    const resize = () => { if (textarea.current) resizeComposer(textarea.current); };
    resize(); window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draft.text]);
  const botMentionNamesKey = topicBots.map(bot => `${bot.id}:${bot.name}`).sort().join("\0");
  useEffect(() => {
    const input = textarea.current;
    if (!input || document.activeElement !== input) return;
    // A user can type a spaced bot name before its asynchronous catalog arrives.
    // Re-evaluate the current caret on actual identity/name changes, not routine polling.
    setMention(mentionQuery(input.value, input.selectionStart, topicBots.map(bot => bot.name)));
    setMentionIndex(0);
  }, [botMentionNamesKey]);
  const mentionPeopleKey = [...members, ...topicBots].map(person => person.id + ":" + person.name).join("\0");
  // Recomputed only when a name changes, so transcript rendering does not depend on routine member refreshes.
  const mentionPeople = useMemo(() => [...members, ...topicBots], [mentionPeopleKey]);
  // The topic's members and bots are its group; former members and models who spoke here follow them.
  const speakersKey = [...new Set(messages.map(speakerKey))].sort().join("\0");
  const tones = useMemo(() => chatTones(mentionPeople.map(person => person.id), speakersKey ? speakersKey.split("\0") : []), [mentionPeople, speakersKey]);
  const boundMention = mention && draft.mentions?.find(binding => binding.start === mention.start);
  const modelMentionBots = mention ? topicBots.filter(bot => mention.query.toLocaleLowerCase().startsWith(bot.name.toLocaleLowerCase() + "-")
    && (!boundMention || boundMention.id === bot.id)).sort((a, b) => b.name.length - a.name.length) : [];
  const longestName = modelMentionBots[0]?.name.length;
  const mentionMembers: (Pick<Member, "id" | "name"> & { model?: string; effort?: string; optionId?: string; owner?: string })[] = !mention ? [] : modelMentionBots.length
    ? botModels.flatMap(model => {
      const bot = modelMentionBots.find(bot => bot.id === model.bot_id && bot.name.length === longestName);
      if (!bot) return [];
      const id = model.id.split("/").slice(2).join("/");
      const [queryModel, queryEffort] = mention.query.slice(bot.name.length + 1).toLocaleLowerCase().split("!");
      if (!id.toLocaleLowerCase().includes(queryModel)) return [];
      return (queryEffort === undefined ? [""] : (model.efforts ?? []).filter(value => value.startsWith(queryEffort)))
        .map(effort => ({ id: bot.id, name: bot.name, model: id, effort, optionId: model.id + "!" + effort,
          owner: modelMentionBots.length > 1 ? members.find(member => member.id === model.owner_user_id)?.name ?? "" : "" }));
    })
    : mentionPeople.filter(member => member.name.toLocaleLowerCase().includes(mention.query.toLocaleLowerCase())).slice(0, 20);
  const chooseMention = (member: Pick<Member, "id" | "name"> & { model?: string; effort?: string }) => {
    if (!mention) return;
    const label = `@${member.name}${member.model ? "-" + member.model : ""}${member.effort ? "!" + member.effort : ""}`, token = label + " ";
    const text = draft.text.slice(0, mention.start) + token + draft.text.slice(mention.end);
    updateDraft({ text, clientId: crypto.randomUUID(), attempted: false, replyTo: draft.replyTo, addTo: draft.addTo,
      mentions: [...editMentions(draft.text, text, draft.mentions), { start: mention.start, end: mention.start + label.length,
        id: member.id, label, model: member.model, effort: member.effort }] });
    const position = mention.start + token.length;
    setMention(null);
    requestAnimationFrame(() => { textarea.current?.focus(); textarea.current?.setSelectionRange(position, position); });
  };
  const referenceMatches = reference && !mention ? matchReferences(referenceTargets, reference.query) : [];
  const chooseReference = (target: ReferenceCandidate) => {
    if (!reference) return;
    const label = "#" + target.label, token = label + " ";
    const text = draft.text.slice(0, reference.start) + token + draft.text.slice(reference.end);
    updateDraft({ text, clientId: crypto.randomUUID(), attempted: false, replyTo: draft.replyTo, addTo: draft.addTo,
      mentions: [...editMentions(draft.text, text, draft.mentions), { start: reference.start, end: reference.start + label.length,
        id: target.id, label, wire: referenceToken(target.kind, target.id) }] });
    const position = reference.start + token.length;
    setReference(null);
    requestAnimationFrame(() => { textarea.current?.focus(); textarea.current?.setSelectionRange(position, position); });
  };
  // One keyboard model serves both menus: `@` people and bots, or `#` topics and projects.
  const completions = mentionMembers.length
    ? mentionMembers.map(member => ({ id: "org-mention-" + (member.optionId ?? member.id), choose: () => chooseMention(member) }))
    : referenceMatches.map(target => ({ id: `org-reference-${target.kind}-${target.id}`, choose: () => chooseReference(target) }));
  const completionIndex = completions.length ? mentionIndex % completions.length : 0;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (topic.kind !== "beta") return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>; setModelError("");
    const refreshConfiguration = async () => {
      try {
        const configuration = await sharedRequest<InferenceConfiguration>(organizationPath(organizationId) + "/inference-configuration", {
          maxAge: 2000, signal: controller.signal });
        if (controller.signal.aborted) return;
        setInferenceConfiguration(configuration);
        const kept = keptReplyModel(replyChoice.current.selectedModel, replyChoice.current.lostModel, topic.default_model,
          configuration.allowed_models);
        setSelectedModel(kept.model); setLostModel(kept.lost);
      } catch (cause) {
        if (aborted(cause)) return;
        if (cause instanceof ApiError && cause.status === 401) onAuthLost(); else setModelError(errorMessage(cause));
      }
      // Display freshness only: the server re-checks policy and admission when a request is sent.
      if (!controller.signal.aborted) timer = schedulePoll(refreshConfiguration, 10000, controller.signal);
    };
    void refreshConfiguration();
    void sharedModelCatalog(organizationId, controller.signal)
      .then((catalog) => { if (!controller.signal.aborted) setModelCatalog(catalog); })
      .catch((cause) => {
        if (aborted(cause)) return;
        if (cause instanceof ApiError && cause.status === 401) onAuthLost(); else setModelError(errorMessage(cause));
      });
    return () => { controller.abort(); clearTimeout(timer); };
  }, [organizationId, topic.kind, topic.default_model, onAuthLost]);
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const value = await sharedRequest<BotModel[]>(root + "/bot-models", { maxAge: 2000, signal: controller.signal });
        if (!controller.signal.aborted) setBotModels(current => unchanged(current, value));
      } catch { /* Keep the last known model choices during a transient refresh failure. */ }
      if (!controller.signal.aborted) timer = schedulePoll(refresh, topic.kind === "beta" ? 5000 : 10000, controller.signal);
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [root, topic.kind]);

  const messagePoller = useRef<{ wake(): void } | null>(null);
  const refreshMessages = useCallback(() => messagePoller.current?.wake(), []);
  useEffect(() => {
    const controller = new AbortController();
    // While the topic event stream is live, it announces new messages and edits by their latest sequences; the
    // poll then fetches exactly what is missing from its cursors, and otherwise runs only as a slow safety net.
    let live = false, loaded = false, healthy = false, watermark = { sequence: 0, updates: 0 };
    const behind = () => watermark.sequence > cursor.current || watermark.updates > editCursor.current;
    const poll = async (): Promise<number | null> => {
      const before = [cursor.current, editCursor.current];
      try {
        let olderPage: boolean | undefined;
        const page = async (): Promise<Message[]> => {
          if (cursor.current) return request<Message[]>(root + `/messages?after=${cursor.current}&limit=200`, { signal: controller.signal });
          if (focus && focusState.current === "pending") {
            try {
              const around = await request<{ messages: Message[]; older: boolean }>(
                root + "/messages/" + encodeURIComponent(focus) + "/context?limit=100", { signal: controller.signal });
              focusState.current = "found"; pendingScroll.current = focus; olderPage = around.older;
              return around.messages;
            } catch (cause) {
              // Deleted, inaccessible and absent messages are indistinguishable; the topic opens at its latest messages.
              if (!(cause instanceof ApiError && (cause.status === 403 || cause.status === 404))) throw cause;
              focusState.current = "missing"; bottom.current = true; setAtBottom(true); setFocusMissing(true);
            }
          }
          const latest = await request<Message[]>(root + `/messages?before=${anchor === null ? Number.MAX_SAFE_INTEGER : anchor + 1}&limit=100`,
            { signal: controller.signal });
          olderPage = latest.length === 100;
          return latest;
        };
        const [incoming, updates] = await Promise.all([
          page().then(incoming => {
            if (!controller.signal.aborted && !cursor.current) {
              setMessages(existing => mergeMessages(existing, incoming)); setLoading(false);
            }
            return incoming;
          }),
          request<{ after: number; messages: Message[] }>(root + "/message-updates?after=" + editCursor.current, { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return null;
        if (!updates || !Array.isArray(updates.messages) || !Number.isSafeInteger(updates.after) || updates.after < editCursor.current)
          throw new Error("Invalid message update response; reconnecting.");
        if (!cursor.current) setOlder(olderPage ?? incoming.length === 100);
        cursor.current = incoming.at(-1)?.sequence ?? cursor.current;
        editCursor.current = updates.after;
        setMessages((existing) => mergeMessages(mergeMessages(existing, incoming), updates.messages.filter(message =>
          existing.some(prior => prior.id === message.id) || incoming.some(prior => prior.id === message.id))));
        setOnline(true); setLoading(false); revalidated.current = true; loaded = true; healthy = true;
        setOpenedThrough(current => current ?? cursor.current);
        if (incoming.some((message) => message.client_id === currentDraft.current.clientId && message.author_id === user.id)) {
          updateDraft(newDraft()); setError("");
        }
        if (behind() && (cursor.current !== before[0] || editCursor.current !== before[1])) return 0;
      } catch (cause) {
        if (aborted(cause)) return null;
        if (cause instanceof ApiError && cause.status === 401) { onAuthLost(); return null; }
        // A topic that is no longer readable must not be shown again from memory.
        if (cause instanceof ApiError && (cause.status === 403 || cause.status === 404)) {
          retained.current.failed = true; if (snapshotKey) rememberTopicSnapshot(snapshotKey, null);
          if (!revalidated.current) setMessages([]);
        }
        setOnline(false); setError(errorMessage(cause)); setLoading(false); healthy = false;
        return 2000;
      }
      return live ? LIVE_SAFETY_POLL_MS : 2000;
    };
    const poller = startPolling(poll, controller.signal);
    messagePoller.current = poller;
    const unsubscribe = subscribeTopicEvents(organizationId, topic.id, {
      // Losing the stream resumes the ordinary cadence at once; becoming live defers a poll scheduled at that cadence
      // and waits for the announced sequences.
      status: status => {
        const next = status === "live";
        if (live && !next && loaded) poller.wake();
        else if (!live && next && healthy) poller.defer(LIVE_SAFETY_POLL_MS);
        live = next;
      },
      messages: value => { watermark = value; if (loaded && behind()) poller.wake(); },
    });
    return () => { unsubscribe(); controller.abort(); messagePoller.current = null; };
  }, [root, anchor, focus, user.id, onAuthLost, organizationId, topic.id]);
  const transcript = useMemo(() => ({ ids: new Set(messages.map(message => message.id)), from: messages[0]?.sequence ?? Infinity }), [messages]);
  // Activity views restart at their active cadence when the transcript gains a message. Its first page is not new:
  // they polled when they mounted, and restarting then would abort and repeat those reads.
  const lastSequence = messages.at(-1)?.sequence ?? 0, firstPage = useRef<number | undefined>(undefined);
  if (firstPage.current === undefined && !loading) firstPage.current = lastSequence;
  const activityWake = firstPage.current === undefined || lastSequence === firstPage.current ? undefined : lastSequence;

  useEffect(() => {
    if (bottom.current && viewport.current && !document.querySelector(".chat-action-menu") && !window.getSelection()?.toString())
      viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [messages]);
  useEffect(() => {
    const id = pendingScroll.current, element = id ? Array.from(viewport.current?.querySelectorAll<HTMLElement>("[data-message-id]") ?? [])
      .find(item => item.dataset.messageId === id) : undefined;
    if (!element) return;
    pendingScroll.current = null; setHighlighted(id);
    element.scrollIntoView({ block: "center" }); element.focus({ preventScroll: true });
  }, [messages]);
  // A linked message is marked for a moment, as in direct messages; then the address drops the link, so a reload opens
  // the topic as usual.
  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => { setHighlighted(null); onLinkSeen?.(highlighted); }, 2600);
    return () => clearTimeout(timer);
  }, [highlighted]);
  // A message on screen is scrolled to and marked again without a new address; one further back opens the
  // conversation around it.
  const revealMessage = useCallback((id: string) => {
    const element = viewport.current?.querySelector<HTMLElement>(`[data-message-id="${id}"]`);
    if (!element) {
      window.history.pushState(null, "", appLink({ organization: organizationId, topic: topic.id, message: id }));
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }
    setHighlighted(null);
    requestAnimationFrame(() => setHighlighted(id));
    element.scrollIntoView({ block: "center" });
  }, [organizationId, topic.id]);
  stepForYou.current = (delta: number) => {
    const index = forYouAt + delta, item = forYou[index];
    if (!forYouShown || !item) return;
    setForYouAt(index);
    const element = viewport.current?.querySelector<HTMLElement>(`[data-message-id="${item.id}"]`), message = messages.find(entry => entry.id === item.id);
    // The transcript follows new messages only while it is at its end; after the step it is wherever the message put it.
    element?.scrollIntoView({ block: "center" }); element?.focus({ preventScroll: true });
    const view = viewport.current;
    if (view) { bottom.current = view.scrollHeight - view.scrollTop - view.clientHeight < 64; setAtBottom(bottom.current); }
    setForYouSaid(`${item.kind === "mention" ? "Mention" : "Reply"} from ${message ? authorLabel(message, members) : "someone"}, ${index + 1} of ${forYou.length} in this topic`);
  };
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (event.defaultPrevented || event.isComposing || !forYouNow.current.shown || target?.isContentEditable
        || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "") || target?.closest("dialog")) return;
      event.preventDefault();
      stepForYou.current(event.key === "ArrowDown" ? 1 : -1);
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);
  const showMessage = useCallback((id: string, event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    revealMessage(id);
  }, [revealMessage]);
  // The right-hand panel shows a brought post's exchange in place of the side chat while it is open. Your next side
  // question can be about a brought post, and an exchange that continues in the side chat is scrolled to there.
  const [excerpt, setExcerpt] = useState<string | null>(null);
  const [askAbout, setAskAbout] = useState<AboutDraft | null>(null);
  const [sideFocus, setSideFocus] = useState<{ id: string; nonce: number } | null>(null);
  useEffect(() => { if (sideChat) setExcerpt(null); }, [sideChat]);
  // While your side chat hides the main chat (Full, or a full-height sheet on a phone), the main chat marks nothing read,
  // and what others post there is counted on “Show main chat”.
  const sideLayout = useSideChatLayout(user.id), phoneWidth = useMedia(PHONE);
  const sideShown = sideChat && topic.kind === "beta" && Boolean(onCloseSideChat)
    && !(excerpt && messages.some(item => item.id === excerpt && item.side_chat));
  const mainHidden = sideShown && hidesMainChat(sideLayout, phoneWidth);
  const mainUnread = mainHidden ? messages.filter(message => message.sequence > readThrough && !isOwnMessage(message, user.id)).length : 0;
  // The topic beside a wide side chat can be narrow on a wide window; it then takes the narrow layout.
  const conversation = useRef<HTMLElement>(null);
  const [narrowTopic, setNarrowTopic] = useState(false);
  useEffect(() => {
    const element = conversation.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setNarrowTopic(element.getBoundingClientRect().width < 560));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // One permission-scoped request reads reactions for every newly loaded message; a reaction change then
  // updates only its own message.
  const [reactions, setReactions] = useState<Record<string, Feedback>>({});
  const reactionsRequested = useRef(new Set<string>());
  useEffect(() => {
    const pending = messages.map(message => message.id).filter(id => !reactionsRequested.current.has(id));
    for (let start = 0; start < pending.length; start += 200) {
      const ids = pending.slice(start, start + 200);
      ids.forEach(id => reactionsRequested.current.add(id));
      void request<Record<string, Feedback>>(root + "/reactions/messages?ids=" + ids.map(encodeURIComponent).join(","))
        .then(value => { if (alive.current) setReactions(current => ({ ...current, ...value })); })
        .catch(cause => {
          ids.forEach(id => reactionsRequested.current.delete(id));
          if (cause instanceof ApiError && cause.status === 401) onAuthLost();
        });
    }
  }, [messages, root, onAuthLost]);

  useEffect(() => {
    const mark = () => {
      const sequence = messages.at(-1)?.sequence ?? 0;
      if (holdRead.current || mainHidden || !bottom.current || document.visibilityState !== "visible" || !document.hasFocus() || sequence <= acknowledged.current) return;
      void request(root + "/read", { method: "PUT", body: { sequence } }).then(() => {
        acknowledged.current = Math.max(acknowledged.current, sequence); onPreference();
      }).catch((cause) => { if (cause instanceof ApiError && cause.status === 401) onAuthLost(); });
    };
    mark(); window.addEventListener("focus", mark); document.addEventListener("visibilitychange", mark);
    return () => { window.removeEventListener("focus", mark); document.removeEventListener("visibilitychange", mark); };
  }, [messages, atBottom, root, onAuthLost, mainHidden]);

  const chooseCommand = (command: TopicCommand) => {
    updateDraft(newDraft()); setMention(null); setReference(null);
    dispatchTopicCommand(topic.id, command);
    textarea.current?.focus();
  };
  /**
   * In a beta topic, a posted message asks the selected model for a reply, unless it mentions a bot. The answer replies
   * to that message, so a reply to an earlier answer continues its thread.
   */
  const askModel = async (message: Message) => {
    if (topic.kind !== "beta" || !selectedModel || topicBots.some((bot) => message.content.includes(`@[${bot.id}]`) || message.content.includes(`@[${bot.id}:`))) return;
    const metadata = modelCatalog?.models.find((model) => model.id === selectedModel);
    const modelRequest = automaticModelAttempt(selectedModel, message.sequence, metadata?.max_completion_tokens ?? 8192);
    if (selectedEffort) modelRequest.effort = selectedEffort;
    onModelAttempt(modelRequest);
    try {
      await requestModelReply(organizationId, topic.id, modelRequest, onModelAttempt);
    } catch (cause) {
      if (!alive.current) return;
      if (cause instanceof ApiError && cause.status === 401) onAuthLost();
      // An unconfirmed request is explained, with retry, in the conversation.
      else if (definitiveRejection(cause)) setError(`Message sent, but ${errorMessage(cause).replace(/^./, (letter) => letter.toLowerCase())}`);
    }
  };
  const send = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!canWrite || sending || !online || (!draft.text.trim() && !files.length) || uploading || (topic.kind === "beta" && !!modelAttempt)) return;
    const command = !files.length && TOPIC_COMMANDS.find(command => draft.text.trim().toLowerCase() === "/" + command.id
      && (command.kinds as readonly string[]).includes(topic.kind));
    if (command) { chooseCommand(command.id); return; }
    if (topic.kind === "beta" && !files.length) {
      const objective = goalCommand(draft.text);
      if (objective !== null) { setGoalDraft(objective); return; }
    }
    const attempt = prepareMessageAttempt(draft);
    updateDraft(attempt); setSending(true); setError(""); setAddNotice("");
    try {
      // The files follow the text as references, as a link pasted into the box always did.
      const sent = new Set(files.map(file => file.key));
      const wireText = [encodeMentions(attempt.text, attempt.mentions), ...files.flatMap(file => file.markdown ? [file.markdown] : [])]
        .filter(Boolean).join("\n\n");
      const body = { content: wireText, client_id: attempt.clientId, ...(attempt.replyTo ? { reply_to: attempt.replyTo } : {}) };
      let addedTo = topic.kind === "beta" ? attempt.addTo : undefined, message: Message;
      try {
        message = await request<Message>(root + "/messages", { method: "POST", body: addedTo ? { ...body, adds_to: addedTo } : body });
      } catch (cause) {
        // The reply finished first: the server posted nothing, so the same message becomes a new question.
        if (!addedTo || !(cause instanceof ApiError) || cause.status !== 409) throw cause;
        const finished = threads.find(thread => thread.root.id === addedTo);
        addedTo = undefined;
        setAddNotice(`${finished ? modelName(finished.root.model) : "The model"}'s reply finished first, so this was sent as a new question.`);
        message = await request<Message>(root + "/messages", { method: "POST", body });
      }
      // Sent files leave the box even if the topic was switched meanwhile; ones added while sending stay.
      changeFiles(current => current.filter(file => {
        if (sent.has(file.key) && file.preview) URL.revokeObjectURL(file.preview);
        return !sent.has(file.key);
      }));
      if (!alive.current) return;
      setMessages((existing) => mergeMessages(existing, [message]));
      // The incremental cursor advances only from a contiguous poll page, not a
      // POST result: another member may have posted intervening messages.
      if (currentDraft.current.clientId === attempt.clientId) updateDraft(newDraft());
      bottom.current = true; setAtBottom(true);
      if (addedTo) return;
      const control = topic.kind === "beta" ? agentCommand(attempt.text) : null;
      if (control) await request(root + "/agents/control", { method: "POST", body: { status: control } });
      else await askModel(message);
    } catch (cause) {
      if (!alive.current) return;
      if (cause instanceof ApiError && cause.status === 401) onAuthLost();
      else setError(errorMessage(cause));
    } finally { if (alive.current) setSending(false); }
  };

  const brought = useCallback((message: Message) => {
    setMessages(existing => mergeMessages(existing, [message]));
    bottom.current = true; setAtBottom(true);
  }, []);
  // A post brought from a side chat shows its author's words and the exchange as a card, which opens it in the panel.
  // A model reply's summary and answer render the same way.
  const renderWords = useCallback((words: string) => <MessageMarkdown markdown={normalizeMathDelimiters(mentionMarkdown(words, mentionPeople))} />,
    [mentionPeople]);
  // A model reply folds to its summary line, or else its first sentence; a bot reply folds only when it writes the line.
  const replyView = (message: Message) => {
    const parts = message.author_kind === "assistant" || message.author_kind === "bot"
      ? replyParts(message.content, { fallback: message.author_kind === "assistant" }) : null;
    return { parts, fold: foldFor(parts, replyOpen(message.id), () => toggleReply(message.id)) };
  };
  const messageBody = (message: Message, { parts, fold } = replyView(message)) =>
    parts ? <ReplyBody parts={parts} fold={fold} render={renderWords} /> : message.side_chat ? <>
    {message.side_chat.words && renderWords(message.side_chat.words)}
    <SideChatCard group={message.side_chat} owner={authorLabel(message, members)} own={isOwnMessage(message, user.id)}
      open={excerpt === message.id} organizationId={organizationId} topicId={topic.id} onShowPost={showMessage}
      onOpen={() => setExcerpt(current => current === message.id ? null : message.id)} />
  </> : <MessageMarkdown markdown={normalizeMathDelimiters(mentionMarkdown(message.content, mentionPeople))} />;
  // Bringing from the side chat offers to answer the newest message from someone else since your own last one.
  const answer = useMemo(() => topic.kind === "beta" ? answerTarget(messages, user.id, message => authorLabel(message, members)) : undefined,
    [topic.kind, messages, user.id, members]);
  const sidePeople = useMemo(() => members.filter(member => member.id !== user.id), [members, user.id]);
  const excerptPost = excerpt ? messages.find(item => item.id === excerpt && item.side_chat) : undefined;
  const excerptAnswered = excerptPost?.reply_to ? messages.find(item => item.id === excerptPost.reply_to) : undefined;
  // A link in the panel to an earlier brought post opens that post's exchange there; other links show the message.
  const openPost = (id: string, event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!messages.some(item => item.id === id && item.side_chat) || event.button !== 0 || event.metaKey || event.ctrlKey
      || event.shiftKey || event.altKey) { showMessage(id, event); return; }
    event.preventDefault(); setExcerpt(id);
  };
  const showAbout = (id: string) => { if (messages.some(item => item.id === id && item.side_chat)) setExcerpt(id); else revealMessage(id); };
  const loadOlder = async () => {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    const height = viewport.current?.scrollHeight ?? 0;
    const scroll = viewport.current?.scrollTop ?? 0;
    try {
      const page = await request<Message[]>(root + `/messages?before=${messages[0].sequence}&limit=100`);
      if (!alive.current) return;
      bottom.current = false; setAtBottom(false); setOlder(page.length === 100);
      setMessages((existing) => mergeMessages(existing, page));
      requestAnimationFrame(() => { if (viewport.current) viewport.current.scrollTop = scroll + viewport.current.scrollHeight - height; });
    } catch (cause) { if (alive.current) setError(errorMessage(cause)); }
    finally { if (alive.current) setLoadingOlder(false); }
  };

  // The transcript is rebuilt only when messages, names, or permissions change; typing in the composer, polling
  // that returns no change, and model-menu updates reuse the same elements. Callbacks read current values from refs.
  const replyAgain = useRef({ selectedModel, selectedEffort, modelCatalog, onModelAttempt, onForked });
  replyAgain.current = { selectedModel, selectedEffort, modelCatalog, onModelAttempt, onForked };
  /** Sends a privacy-refused reply's request again with an allowed model, which also becomes the topic's reply model here. */
  const sendWith = useCallback(async (run: ModelRun, model: string) => {
    const { modelCatalog, onModelAttempt } = replyAgain.current;
    chooseReplyModel(model);
    const metadata = modelCatalog?.models.find(item => item.id === model);
    const attempt = automaticModelAttempt(model, run.context_through_sequence, metadata?.max_completion_tokens ?? 8192);
    onModelAttempt(attempt);
    try {
      await requestModelReply(organizationId, topic.id, attempt, onModelAttempt);
    } catch (cause) {
      if (!alive.current) return;
      if (cause instanceof ApiError && cause.status === 401) onAuthLost();
      // An unconfirmed request is explained, with retry, in the conversation.
      else if (definitiveRejection(cause)) setError(errorMessage(cause));
    }
  }, [organizationId, topic.id, onAuthLost, chooseReplyModel]);
  const refusal = useMemo(() => {
    const allowed = inferenceConfiguration?.allowed_models ?? [];
    const recommended = modelOptionGroups(allowed, modelCatalog).recommended;
    return {
      // The same model's paid route first, then the topic's default, then the recommended and first allowed models.
      replacement: (failed: string) => [failed.replace(/:free$/, ""), topic.default_model, ...recommended, allowed[0]]
        .find((id): id is string => !!id && id !== failed && allowed.includes(id)) ?? null,
      onSendWith: (run: ModelRun, model: string) => void sendWith(run, model),
      onChoose: () => setPickModel(value => value + 1),
    };
  }, [inferenceConfiguration, modelCatalog, topic.default_model, sendWith]);
  // Running replies change the transcript only through what they offer each message, so polling rebuilds it rarely.
  const runsNow = useRef({ betaRuns, threads });
  runsNow.current = { betaRuns, threads };
  const threadKey = topic.kind !== "beta" ? "" : JSON.stringify([
    threads.map(thread => [thread.root.id, thread.root.model, thread.root.context_through_sequence, thread.active, thread.additions]),
    betaRuns.map(run => [run.context_through_sequence, run.requested_by, run.status, run.answer_state?.next_run, run.message_id]),
  ]);
  const canReplyAgain = topic.kind === "beta" && Boolean(selectedModel) && canWrite && online && !modelAttempt;
  const undoAddition = async (message: Message, addition: ReplyAddition) => {
    try {
      const undone = await request<{ moved: boolean; cancelled_runs: string[] }>(organizationPath(organizationId) + "/inference-runs/"
        + encodeURIComponent(addition.run_id) + "/additions/" + encodeURIComponent(message.id), { method: "DELETE" });
      if (!alive.current) return;
      setMessages(existing => mergeMessages(existing, [{ ...message, addition: undefined }]));
      // A moved message lost its own queued reply; undoing the move asks for that reply again.
      const { selectedModel, selectedEffort, modelCatalog, onModelAttempt } = replyAgain.current;
      if (undone.moved && undone.cancelled_runs.length && selectedModel) {
        const metadata = modelCatalog?.models.find(model => model.id === selectedModel);
        const attempt = automaticModelAttempt(selectedModel, message.sequence, metadata?.max_completion_tokens ?? 8192);
        if (selectedEffort) attempt.effort = selectedEffort;
        onModelAttempt(attempt);
        await requestModelReply(organizationId, topic.id, attempt, onModelAttempt);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onAuthLost(); else setError(errorMessage(cause));
    }
  };
  const workflowRunKey = topic.kind === "gamma" ? workflowActivity.map(entry => entry.id).join(",") : "";
  const memberNames = useMemo(() => Object.fromEntries(members.map(member => [member.id, member.name])), [members]);
  const undoNow = useRef({ undoAddition, messages });
  undoNow.current = { undoAddition, messages };
  const undoFromReply = useCallback((addition: ReplyAddition) => {
    const message = undoNow.current.messages.find(item => item.id === addition.message_id);
    if (message) void undoNow.current.undoAddition(message, addition);
  }, []);
  const messageActivity: TopicActivity[] = useMemo(() => {
  const workflowRuns = new Set(workflowRunKey.split(","));
  // Later messages added to a reply appear in that reply's timeline, then under its answer, instead of in the transcript.
  const { threads } = runsNow.current;
  const folded = new Set(messages.flatMap(message => message.additions?.map(addition => addition.message_id) ?? []));
  const inReply = (message: Message) => {
    const addition = threads.flatMap(thread => thread.additions).find(item => item.message_id === message.id) ?? message.addition;
    return topic.kind === "beta" && shownInReply(addition, Boolean(threads.find(thread => thread.root.id === addition?.run_id)?.active), folded);
  };
  const visibleMessages = messages.filter(message => (topic.kind !== "gamma" || !message.workflow_run_id
    || !workflowRuns.has("workflow:" + message.workflow_run_id)) && !inReply(message));
  const groups = topic.kind === "alpha" ? alphaMessageGroups(visibleMessages) : visibleMessages.map(message => [message]);
  const byId = new Map(messages.map(message => [message.id, message]));
  const replyCounts = threadReplyCounts(messages);
  const { items: forYouList, at: forYouIndex, shown: forYouOn } = forYouNow.current;
  const forYouKinds = new Map(forYouOn ? forYouList.map(item => [item.id, item.kind]) : []), forYouCurrent = forYouOn ? forYouList[forYouIndex]?.id : undefined;
  // Under your message: how many of its thread's replies are new to you since the topic opened.
  const freshReplies = new Map<string, number>();
  for (const item of forYouOn ? forYouList : []) if (item.kind === "reply") freshReplies.set(item.root, (freshReplies.get(item.root) ?? 0) + 1);
  const speaker = (message: Message) => isOwnMessage(message, user.id) ? "You" : authorLabel(message, members);
  const markUnread = (message: Message) => {
    holdRead.current = true; setUnreadFrom(message.sequence);
    void request(root + "/unread", { method: "PUT", body: { message_id: message.id } }).then(() => onPreference()).catch(cause => {
      holdRead.current = false; setUnreadFrom(null);
      if (cause instanceof ApiError && cause.status === 401) onAuthLost(); else setError(errorMessage(cause));
    });
  };
  return groups.map((group, groupIndex) => ({
      id: "message:" + group[0].id, created_at: group[0].created_at, sequence: group[0].sequence, body: <>
      {topic.kind === "alpha" && (groupIndex === 0 || new Date(groups[groupIndex - 1][0].created_at * 1000).toDateString() !== new Date(group[0].created_at * 1000).toDateString())
        && <div className="org-message-day"><time dateTime={new Date(group[0].created_at * 1000).toISOString().slice(0, 10)}>{new Date(group[0].created_at * 1000).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</time></div>}
      <div className={"org-message-group org-speaker-" + (group[0].author_kind ?? "human") + " " + speakerTone(group[0], tones)
        + (isOwnMessage(group[0], user.id) ? " org-message-group-mine" : "")}>{group.map((message, index) => {
        const { threads } = runsNow.current;
        const answering = topic.kind === "beta" && canWrite ? threadAnswering(threads, message.sequence) : undefined;
        const addition = topic.kind === "beta" ? threads.flatMap(thread => thread.additions).find(item => item.message_id === message.id)
          ?? message.addition : undefined;
        const additionThread = addition ? threads.find(thread => thread.root.id === addition.run_id) : undefined;
        const view = replyView(message);
        const movable = topic.kind === "beta" && canWrite && !addition && message.author_id === user.id
          && (message.author_kind ?? "human") === "human" ? moveTarget(threads, message) : undefined;
        return <React.Fragment key={message.id}>
        {message.sequence === unreadFrom && <div className="org-unread-divider" role="separator" aria-label="New messages"><span>New</span></div>}<article className={"org-message " + (index ? "org-message-continuation " : "") + (message.author_kind !== "assistant" && message.author_id === user.id ? "org-message-own" : "") + (message.id === highlighted ? " org-message-linked" : "")
          + (forYouKinds.has(message.id) ? " org-message-for-you" : "") + (message.id === forYouCurrent ? " org-message-for-you-current" : "")}
        key={message.id} id={"message-" + message.sequence} data-sequence={message.sequence} data-message-id={message.id}
        tabIndex={message.id === focus || forYouKinds.has(message.id) ? -1 : undefined} aria-current={message.id === highlighted ? "location" : undefined}>
        {message.reply_to && <ReplyPointer original={byId.get(message.reply_to)} onOpen={() => setThreadFor(message.id)}
          label={byId.get(message.reply_to) && speaker(byId.get(message.reply_to)!)} />}
        {forYouKinds.has(message.id) && <span className="org-for-you-tag">{forYouKinds.get(message.id) === "mention" ? "@ Mentions you" : "↩ Reply to you"}</span>}
        <header>{!index && <strong>{speaker(message)}</strong>}
          <time dateTime={new Date(message.created_at * 1000).toISOString()} title={new Date(message.created_at * 1000).toLocaleString()}>{topic.kind === "alpha" ? new Date(message.created_at * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : new Date(message.created_at * 1000).toLocaleString()}</time></header>
        {messageBody(message, view)}
        {!!message.files?.length && <ReplyFiles topicId={topic.id} files={message.files} />}
        <ReplyFooter message={{ ...message, continued: continuation(message, runsNow.current.betaRuns) }} userId={user.id}
          names={memberNames} fold={view.fold} onShowMessage={revealMessage} />
        {!message.reply_to && !!replyCounts.get(message.id) && <ThreadCount count={replyCounts.get(message.id)!} fresh={freshReplies.get(message.id)}
          onOpen={() => setThreadFor(message.id)} />}
        {addition && <p className={"org-addition-receipt" + (addition.read_at === null && additionThread?.active ? " org-addition-waiting" : "")}
          role="status"><span aria-hidden="true">↳</span>{additionReceipt(addition, additionThread?.root.model ?? "the model", Boolean(additionThread?.active))}
          {addition.read_at === null && additionThread?.active && message.author_id === user.id && canWrite && <button type="button"
            onClick={() => void undoAddition(message, addition)}>Undo</button>}</p>}
        <MessageActions organizationId={organizationId} topicId={topic.id} messageId={message.id}
          people={mentionPeople} batchedReactions reactions={reactions[message.id]}
          onReply={canWrite ? () => { if (answering) startAdding.current(answering.root.id); else startReply.current(message.id); } : undefined}
          replyLabel={answering ? `Add to ${modelName(answering.root.model)}'s reply` : undefined}
          moveInto={movable ? { label: `Move into ${modelName(movable.root.model)}'s thread`,
            blocked: moveBlocked(runsNow.current.betaRuns, message, user.id),
            onMove: async () => {
              const added = await request<ReplyAddition>(organizationPath(organizationId) + "/inference-runs/"
                + encodeURIComponent(movable.root.id) + "/additions", { method: "POST", body: { message_id: message.id } });
              setMessages(existing => mergeMessages(existing, [{ ...message, addition: added }]));
            } } : undefined}
          message={message} canEdit={canWrite && message.author_kind !== "assistant" && message.author_kind !== "bot" && message.author_id === user.id
            && !message.side_chat}
          onEdited={updated => setMessages(existing => mergeMessages(existing, [updated]))}
          onReplyAgain={canReplyAgain ? async () => {
            const { selectedModel, selectedEffort, modelCatalog, onModelAttempt } = replyAgain.current;
            const metadata = modelCatalog?.models.find(model => model.id === selectedModel);
            const attempt = automaticModelAttempt(selectedModel, message.sequence, metadata?.max_completion_tokens ?? 8192);
            if (selectedEffort) attempt.effort = selectedEffort;
            onModelAttempt(attempt);
            await requestModelReply(organizationId, topic.id, attempt, onModelAttempt);
          } : undefined}
          kind={topic.kind} canWrite={canWrite} onForked={(id) => {
            const { selectedModel, onForked } = replyAgain.current;
            try { if (selectedModel) localStorage.setItem(`reasoning-model:${user.id}:${organizationId}:${id}`, selectedModel); }
            catch { /* Storage is optional. */ }
            onForked(id);
          }} onAuthLost={onAuthLost} onMarkUnread={() => markUnread(message)} />
      </article></React.Fragment>; })}</div></> }));
  }, [messages, reactions, workflowRunKey, topic.kind, topic.id, mentionPeople, tones, members, user.id, organizationId, canWrite, canReplyAgain, onAuthLost, focus, highlighted, excerpt, unreadFrom, threadKey, replyOpen, revealMessage, forYouKey]);
  // Chosen files wait as chips above the text, each uploading on its own, and are sent with the message.
  const uploading = files.some(file => !file.markdown);
  const freshDraft = () => { if (currentDraft.current.attempted) updateDraft({ ...currentDraft.current, clientId: crypto.randomUUID(), attempted: false }); };
  const attachFiles = (chosen: File[]) => {
    const change = changeFiles, room = MAX_DIRECT_ATTACHMENTS - files.length;
    setError(chosen.length > room ? `A message can carry at most ${MAX_DIRECT_ATTACHMENTS} files.` : "");
    const pending = chosen.slice(0, Math.max(0, room)).map(file => ({ file, item: pendingFile(file, true) }));
    change(current => [...current, ...pending.map(({ item }) => item)]);
    const settle = (key: string, value: Partial<PendingFile>) => change(current => current.map(file => file.key === key ? { ...file, ...value } : file));
    for (const { file, item } of pending) {
      void uploadMedia(file, organizationId, topic.id).then(value => settle(item.key, { markdown: value.markdown }), cause => {
        if (cause instanceof ApiError && cause.status === 401) onAuthLost();
        settle(item.key, { error: errorMessage(cause) });
      });
    }
    freshDraft();
    requestAnimationFrame(() => textarea.current?.focus());
  };
  const removeFile = (key: string) => {
    changeFiles(current => current.filter(file => {
      if (file.key === key && file.preview) URL.revokeObjectURL(file.preview);
      return file.key !== key;
    }));
    freshDraft();
  };
  // The plus sits under the box beside the model picker in AI chats, and inside the box on its left everywhere else.
  const attach = <span ref={attachmentControl} className="org-composer-attach"><AttachFilesButton
    disabled={!canWrite || sending || (topic.kind === "beta" && !!modelAttempt)} onFiles={attachFiles} dataFiles /></span>;
  return <MediaScope.Provider value={{ organizationId, topicId: topic.id, canWrite }}><div className={"org-conversation-row" + (mainHidden && !phoneWidth ? " org-side-full-row" : "")}
    style={{ "--side-chat-share": String(sideLayout.desktop.width ?? 0) } as React.CSSProperties}><section ref={conversation}
    className={"org-conversation" + (narrowTopic ? " org-conversation-narrow" : "")} aria-label="Topic conversation">
    {texOpen && <TexRequestDialog bots={botModels} names={botNames} onClose={() => setTexOpen(false)} onPrepare={(source, bot) => {
      const label = `@${botNames[bot.bot_id] ?? bot.name}`;
      updateDraft({ text: label + " " + texRequest(source), clientId: crypto.randomUUID(), attempted: false,
        mentions: [{ start: 0, end: label.length, id: bot.bot_id, label }] });
      setTexOpen(false); setMention(null); requestAnimationFrame(() => textarea.current?.focus());
    }} />}
    {threadFor && <ThreadDialog key={threadFor} messagesPath={root + "/messages"} messageId={threadFor} canWrite={canWrite}
      onClose={() => { setThreadFor(null); setThreadAdding(undefined); }} onAuthLost={onAuthLost} onPosted={message => {
        setMessages(existing => mergeMessages(existing, [message]));
        // A reply written in the thread asks the model too, like one sent from the box; an addition joins a running one.
        if (!modelAttempt && !message.addition) void askModel(message);
      }}
      addTo={threadAddTo && { id: threadAddTo.root.id, label: modelName(threadAddTo.root.model) }} onStopAdding={() => setThreadAdding(undefined)}
      live={messages} attach={canWrite ? file => uploadMedia(file, organizationId, topic.id) : undefined} dataFiles
      working={shown => topic.kind === "beta" && shown.map(message => {
        // A reply at work on a message of the thread shows trimmed here; its answer joins the thread when it arrives.
        const answering = threadAnswering(threads, message.sequence);
        if (!answering || pausedRun(answering.root)) return null;
        const id = answering.root.id;
        return <WorkingCard key={id} run={answering.root} additions={answering.additions} userId={user.id} names={memberNames}
          onUndo={undoFromReply} adding={threadAdding === id}
          onAdd={canWrite ? () => setThreadAdding(current => current === id ? undefined : id) : undefined}
          onStop={online && (canManage || answering.root.requested_by === user.id) ? () => void stopReply.current?.(id) : undefined} />;
      })}
      renderGroup={group => <div className={"org-message-group org-speaker-" + (group[0].author_kind ?? "human") + " " + speakerTone(group[0], tones)
        + (isOwnMessage(group[0], user.id) ? " org-message-group-mine" : "")}>{group.map((message, index) => {
        const view = replyView(message);
        return <article key={message.id} className={"org-message" + (index ? " org-message-continuation" : "")}>
        <header>{!index && <strong>{isOwnMessage(message, user.id) ? "You" : authorLabel(message, members)}</strong>}
          <time dateTime={new Date(message.created_at * 1000).toISOString()}>{index ? new Date(message.created_at * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
            : new Date(message.created_at * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time></header>
        {messageBody(message, view)}
        <ReplyFooter message={{ ...message, continued: continuation(message, betaRuns) }} userId={user.id} names={memberNames}
          fold={view.fold} /></article>;
      })}</div>} />}
    {topic.kind === "beta" && <ForkOrigin organizationId={organizationId} topicId={topic.id} />}
    {focusMissing && <p role="status" className="org-link-notice">The linked message is unavailable. It may have been removed, or you may not have access to it.
      <button type="button" aria-label="Dismiss notice" onClick={() => setFocusMissing(false)}>×</button></p>}
    <div className="org-stream">
    <div className="org-transcript" ref={viewport} tabIndex={0} aria-label="Message history" onScroll={() => {
      const view = viewport.current;
      if (view) { bottom.current = view.scrollHeight - view.scrollTop - view.clientHeight < 64; setAtBottom(bottom.current); }
    }}>
      {older && messages.length > 0 && <button className="org-older" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? "Loading…" : "Load earlier messages"}</button>}
      {loading && <p role="status" className="org-empty">Loading conversation…</p>}
      {!loading && messages.length === 0 && topic.kind !== "gamma" && <div className="org-empty"><h2>Start the conversation</h2><p>{canWrite ? "Write the first message below." : "Messages will appear here."}</p></div>}
      {orderedActivity([...messageActivity, ...workflowActivity, ...computeActivity, ...betaActivity, ...botActivity])
        .map(item => <div key={item.id} data-activity-id={item.id}>{item.body}</div>)}
      {topic.kind === "beta" && <BetaConversation organizationId={organizationId} topicId={topic.id} userId={user.id}
        canWrite={canWrite} canManage={canManage} online={online} toolbarTarget={composerButton} hidePlay={Boolean(draft.text.trim() || files.length)}
        attempt={modelAttempt} onAttempt={onModelAttempt} onAuthLost={onAuthLost} onActivity={setBetaActivity} wake={activityWake}
        onRuns={setBetaRuns} stopRef={stopReply} addingTo={adding?.root.id} onAddTo={onAddTo} onUndoAddition={undoFromReply} names={memberNames}
        transcript={transcript} onReplyPending={refreshMessages} refusal={refusal} renderMarkdown={renderSideMarkdown} />}
      <BotConversation organizationId={organizationId} topicId={topic.id} names={botNames} userId={user.id}
        canWrite={canWrite} canManage={canManage} onActivity={setBotActivity} onAuthLost={onAuthLost} wake={activityWake} />

    </div>
    {!atBottom && messages.length + workflowActivity.length + computeActivity.length + betaActivity.length > 0 && <NewestMessageButton unseen={unseen} onJump={() => {
      bottom.current = true; setAtBottom(true); if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
    }} />}
    {forYouShown && (() => {
      const current = forYou[forYouAt], author = current && messages.find(message => message.id === current.id);
      const mentions = forYou.filter(item => item.kind === "mention").length;
      return <div className="org-for-you-bar" role="toolbar" aria-label="Mentions and replies in this topic"
        onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setForYouClosed(true); viewport.current?.focus(); } }}>
        <span className="org-for-you-bar-text">{current
          ? <><b aria-hidden="true">{current.kind === "mention" ? "@" : "↩"}</b>{current.kind === "mention" ? "Mention" : "Reply"} from {author ? authorLabel(author, members) : "someone"}
            <small>{forYouAt + 1} of {forYou.length}</small></>
          : <><b aria-hidden="true">{mentions ? "@" : "↩"}</b>{forYouTally(mentions, forYou.length - mentions)} for you here</>}</span>
        <button type="button" aria-label="Previous mention or reply" title="Previous · Alt+Shift+↑" disabled={forYouAt <= 0} onClick={() => stepForYou.current(-1)}>↑</button>
        <button type="button" aria-label="Next mention or reply" title="Next · Alt+Shift+↓" disabled={forYouAt >= forYou.length - 1} onClick={() => stepForYou.current(1)}>↓</button>
        <button type="button" aria-label="Close" title="Close · Esc" onClick={() => setForYouClosed(true)}>×</button>
      </div>;
    })()}
    <span className="org-visually-hidden" role="status">{forYouSaid}</span>
    </div>
    {!online && <p role="status" className="org-reconnecting">Reconnecting…</p>}
    {error && <p role="alert" className="org-error org-conversation-error">{error}</p>}
    {topic.kind === "beta" && <ResearchControls organizationId={organizationId} topicId={topic.id} userId={user.id}
      toolbarTarget={composerTools} menuTarget={menuTarget} capabilitiesTarget={capabilitiesSlot}
      instructions={<TopicSystemPrompt organizationId={organizationId} topicId={topic.id} onAuthLost={onAuthLost} revision={promptRevision} bare />} catalog={replyCatalog} allowedModels={replyConfiguration?.allowed_models ?? []}
      selectedEffort={selectedEffort}
      selectedModel={selectedModel} canWrite={canWrite} canManage={canManage} online={online} goalDraft={goalDraft}
      onGoalDraftDone={() => setGoalDraft(null)} onGoalStarted={(objective) => {
        if (goalCommand(currentDraft.current.text) === objective) updateDraft(newDraft()); onPreference();
      }} onPrepareReview={modelAttempt || draft.attempted ? undefined : text => {
        if (!canWrite) return;
        updateDraft({ ...currentDraft.current, text: [currentDraft.current.text.trim(), text].filter(Boolean).join("\n\n"), clientId: crypto.randomUUID(), attempted: false });
        requestAnimationFrame(() => textarea.current?.focus());
      }} onSettingsChanged={() => setPromptRevision(value => value + 1)} onAuthLost={onAuthLost} />}
      {topic.kind === "gamma" && <WorkflowConversation organizationId={organizationId} topicId={topic.id} userId={user.id} menuTarget={menuTarget}
        canWrite={canWrite} canManage={canManage} attempt={workflowAttempt} onAttempt={onWorkflowAttempt}
        executionAttempt={workflowExecutionAttempt} onExecutionAttempt={onWorkflowExecutionAttempt} onAuthLost={onAuthLost} toolbarTarget={composerButton}
        hidePlay={Boolean(draft.text.trim() || files.length)} onActivity={setWorkflowActivity} />}
      {topic.kind !== "alpha" && <ComputeConversation organizationId={organizationId} topicId={topic.id} userId={user.id}
        canWrite={canWrite} canManage={canManage} attempt={computeAttempt} onAttempt={onComputeAttempt} onAuthLost={onAuthLost} toolbarTarget={composerTools} onActivity={setComputeActivity} />}
    <form className="org-composer" onSubmit={(event) => void send(event)}>
      <SlashCommandPalette topicId={topic.id} kind={topic.kind} text={draft.text} onSelect={chooseCommand} />
      {addNotice && <p role="status" className="org-add-notice">{addNotice}
        <button type="button" aria-label="Dismiss notice" onClick={() => setAddNotice("")}>×</button></p>}
      <div className={"org-composer-box" + (adding ? " org-composer-adding" : "")}>
      {adding && <div className="org-adding-bar" role="status"><span aria-hidden="true">↳</span>
        <span className="org-adding-bar-text">Adding to {modelName(adding.root.model)}'s reply to the {
          new Date((messages.find(item => item.sequence === adding.root.context_through_sequence)?.created_at
            ?? adding.root.created_at ?? 0) * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} question</span>
        <button type="button" aria-label="Stop adding" title="Back to a new question · Esc" onClick={cancelAdding}>×</button></div>}
      {draft.replyTo && <ReplyBar original={replyOriginal} label={replyOriginal && authorLabel(replyOriginal, members)} onCancel={cancelReply} />}
      {topic.kind === "beta" && lostModel && !selectedModel && <p className="org-composer-notice" role="status">{lostModel} is no longer available.{" "}
        <button type="button" className="org-composer-notice-action" onClick={() => setPickModel(value => value + 1)}>Choose another model.</button></p>}
      <PendingFiles files={files} onRemove={removeFile} />
      <label className="org-visually-hidden" htmlFor="org-message">Message</label>
      <div className="org-composer-row">{(topic.kind !== "beta" || adding) && attach}<div className="org-composer-input"><MentionMirror ref={mirror} text={draft.text} bindings={draft.mentions} self={user.id} />
      <textarea id="org-message" ref={textarea} onScroll={event => { if (mirror.current) mirror.current.scrollTop = event.currentTarget.scrollTop; }} placeholder={!canWrite ? "You have read-only access" : topic.kind === "beta" && modelAttempt
        ? modelAttempt.unconfirmed ? "Retry or dismiss the unconfirmed reply request before sending another message"
          : "Sending the reply request…" : adding ? `Add to ${modelName(adding.root.model)}'s reply…` : topic.kind === "beta" && selectedModel
      ? `Message ${catalogModel(replyCatalog, selectedModel)?.execution_source === "bot"
        ? catalogModel(replyCatalog, selectedModel)?.name : selectedModel}…` : "Write a message…"} value={draft.text}
        disabled={!canWrite || sending || (topic.kind === "beta" && !!modelAttempt)} maxLength={16000} rows={1} onChange={(event) => {
          updateDraft({ text: event.target.value, clientId: draft.attempted || !draft.clientId ? crypto.randomUUID() : draft.clientId,
            attempted: false, mentions: editMentions(draft.text, event.target.value, draft.mentions), replyTo: draft.replyTo, addTo: draft.addTo });
          setMention(mentionQuery(event.target.value, event.target.selectionStart, topicBots.map(bot => bot.name)));
          setReference(referenceQuery(event.target.value, event.target.selectionStart)); setMentionIndex(0);
        }} onSelect={(event) => {
          setMention(mentionQuery(event.currentTarget.value, event.currentTarget.selectionStart, topicBots.map(bot => bot.name)));
          setReference(referenceQuery(event.currentTarget.value, event.currentTarget.selectionStart));
        }}
        aria-autocomplete="list" aria-controls={completions.length ? mentionMembers.length ? "org-mention-list" : "org-reference-list" : undefined}
        aria-activedescendant={completions.length ? completions[completionIndex].id : undefined}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            if (!mention && !reference && draft.replyTo) cancelReply();
            else if (!mention && !reference && draft.addTo) cancelAdding();
            setMention(null); setReference(null); return;
          }
          if (event.key === "Tab" && (mention || reference) && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            if (completions.length) completions[completionIndex].choose();
            return;
          }
          if (event.key === "Tab") { setMention(null); setReference(null); return; }
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); setMention(null); setReference(null); void send(); return; }
          if (event.key === "Enter" && event.shiftKey) return;
          if (completions.length && ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) {
            event.preventDefault();
            if (event.key === "Enter") completions[completionIndex].choose();
            else setMentionIndex((index) => (index + (event.key === "ArrowDown" ? 1 : -1) + completions.length) % completions.length);
            return;
          }
          if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); setMention(null); setReference(null); void send(); }
        }} /></div>
        {/* One button: the return symbol is grey with an empty box and active with text; while work runs it is Stop. */}
        <div className="org-composer-send">
          {(topic.kind === "alpha" || draft.text.trim() || files.length > 0) && <button className="org-composer-button org-send-play"
            aria-label={sending ? "Sending…" : uploading ? "Waiting for uploads" : draft.attempted ? "Retry send" : "Send"}
            title={uploading ? "Wait for the uploads to finish, or remove the failed ones" : draft.attempted ? "Retry send" : "Send message"}
            disabled={!canWrite || sending || !online || (!draft.text.trim() && !files.length) || uploading || (topic.kind === "beta" && !!modelAttempt)}>
            {sending ? <span aria-hidden="true">…</span> : <ReturnIcon />}</button>}
          {topic.kind !== "alpha" && <div className="org-composer-transport" ref={setComposerButton} />}
        </div></div>
      </div>
      {topic.kind === "beta" && <div className="org-composer-controls" hidden={Boolean(adding)}>
        {!adding && attach}
        <div className="org-composer-tools" ref={setComposerTools} />
        <div className="org-composer-model">
          <span className="org-composer-capabilities" ref={setCapabilitiesSlot} />
          <BetaModelMenu configuration={replyConfiguration} catalog={replyCatalog} selected={selectedModel} tools={topic.knowledge_tools}
            disabled={sending || !!modelAttempt} error={selectedModel.startsWith("bot/") ? "" : modelError} onSelect={chooseReplyModel} openSignal={pickModel} />
          <EffortPicker model={selectedModel} catalog={replyCatalog} effort={effort} disabled={sending || !!modelAttempt} onSelect={chooseEffort} />
        </div>
      </div>}
      {mentionMembers.length > 0 && <div id="org-mention-list" role="listbox" className="org-mention-menu" aria-label="Mention a member">
        {mentionMembers.map((member, index) => <button type="button" role="option" tabIndex={-1} id={"org-mention-" + (member.optionId ?? member.id)}
          aria-selected={index === mentionIndex % mentionMembers.length} key={member.optionId ?? member.id}
          onMouseDown={(event) => event.preventDefault()} onClick={() => chooseMention(member)}>
          <span className={"org-mention-avatar " + toneClass(tones, member.id)} aria-hidden="true">{mentionInitials(member.name)}</span>
          <span className="org-mention-option-name">{member.name}{member.model ? "-" + member.model : ""}{member.effort ? "!" + member.effort : ""}</span>
          {member.owner && <small> · {member.owner}</small>}</button>)}</div>}
      {!mentionMembers.length && referenceMatches.length > 0 && <div id="org-reference-list" role="listbox" className="org-mention-menu" aria-label="Reference a topic or project">
        {referenceMatches.map((target, index) => <button type="button" role="option" tabIndex={-1} id={`org-reference-${target.kind}-${target.id}`}
          aria-selected={index === completionIndex} key={target.kind + ":" + target.id}
          onMouseDown={(event) => event.preventDefault()} onClick={() => chooseReference(target)}>{target.label}<small> · {target.detail}</small></button>)}</div>}
    </form>
  </section>
  {excerptPost?.side_chat && <BroughtPanel post={{ id: excerptPost.id, created_at: excerptPost.created_at, side_chat: excerptPost.side_chat }}
    owner={authorLabel(excerptPost, members)} own={isOwnMessage(excerptPost, user.id)} organizationId={organizationId} topicId={topic.id}
    answers={excerptAnswered && (isOwnMessage(excerptAnswered, user.id) ? "you" : authorLabel(excerptAnswered, members))}
    tones={tones} canAsk={canWrite} renderMarkdown={renderSideMarkdown} onClose={() => setExcerpt(null)} onShowPost={openPost}
    onContinue={() => {
      const last = excerptPost.side_chat!.messages.at(-1);
      setExcerpt(null); onOpenSideChat?.();
      if (last) setSideFocus({ id: last.id, nonce: Date.now() });
    }}
    onAsk={() => {
      setExcerpt(null); onOpenSideChat?.();
      setAskAbout({ message_id: excerptPost.id, author_name: authorLabel(excerptPost, members), title: groupTitle(excerptPost.side_chat!) });
    }} />}
  {sideChat && topic.kind === "beta" && onCloseSideChat && <LazyView label="Side chat"><SideChat organizationId={organizationId} topic={topic}
    userId={user.id} canWrite={canWrite} model={selectedModel} effort={selectedEffort} onClose={onCloseSideChat} onAuthLost={onAuthLost}
    people={sidePeople} tones={tones} answer={answer} hidden={Boolean(excerptPost)} about={askAbout} onAbout={setAskAbout}
    focusMessage={sideFocus} onFocused={() => setSideFocus(null)} onShowAbout={showAbout}
    maxTokens={modelCatalog?.models.find(model => model.id === selectedModel)?.max_completion_tokens ?? null}
    onBrought={brought} onShowPost={showMessage} renderMarkdown={renderSideMarkdown} mainUnread={mainUnread} /></LazyView>}
  </div></MediaScope.Provider>;
}

function Administration({ organization, onClose, onRefresh, onAuthLost }: { organization: Organization; onClose: () => void; onRefresh: () => void; onAuthLost: () => void }) {
  const [tab, setTab] = useState<"users" | "invitations" | "ai" | "bots" | "compute" | "feedback">("users");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [mail, setMail] = useState<InvitationMail>({ enabled: false, daily_limit: null, worker_running: false });
  const [sendEmail, setSendEmail] = useState(false);
  const inviteAttempt = useRef<{ email: string; role: string; client_id: string } | null>(null);
  const resendAttempts = useRef<Record<string, string>>({});
  const [keys, setKeys] = useState<KeyMetadata[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [keyValue, setKeyValue] = useState("");
  const [keyLabel, setKeyLabel] = useState("");
  const [keyFormOpen, setKeyFormOpen] = useState(false);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const root = organizationPath(organization.id);
  // Each tab loads only what it shows; the bot and compute tabs load their own data.
  const reload = useCallback(async () => {
    if (tab === "invitations") await Promise.all([
      request<Invitation[]>(root + "/invitations").then(setInvitations), request<InvitationMail>(root + "/invitation-mail").then(setMail),
    ]);
    else if (tab === "ai") await Promise.all([
      request<KeyMetadata[]>(root + "/provider-keys").then(setKeys),
    ]);
  }, [root, tab]);
  useEffect(() => { void reload().catch((cause) => setError(errorMessage(cause))); }, [reload]);
  useEffect(() => {
    if (tab !== "invitations") return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      void request<Invitation[]>(root + "/invitations", { signal: controller.signal }).then(setInvitations).catch((cause) => {
        if (aborted(cause)) return;
        if (cause instanceof ApiError && cause.status === 401) onAuthLost();
        else setError(errorMessage(cause));
      });
    }, 3000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [tab, root, onAuthLost]);
  const action = async (work: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await work(); await reload(); onRefresh(); } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <Dialog title={organization.name + " administration"} onClose={onClose}>
    <nav className="org-admin-tabs" aria-label="Administration">{(["users", "invitations", "ai", "bots", "compute", "feedback"] as const).map((value) =>
      <button key={value} aria-pressed={tab === value} onClick={() => { setTab(value); setError(""); }}>{value === "ai" ? "Inference" : value[0].toUpperCase() + value.slice(1)}</button>)}</nav>
    {error && <p role="alert" className="org-error">{error}</p>}
    {tab === "bots" && <LazyView label="Bot administration"><BotAdministration key={organization.id} organizationId={organization.id} /></LazyView>}
    {tab === "feedback" && <FeedbackAdministration key={organization.id} organizationId={organization.id} onAuthLost={onAuthLost} />}
    {tab === "compute" && <LazyView label="Compute administration"><ComputeAdministration key={organization.id} organizationId={organization.id} onAuthLost={onAuthLost} /></LazyView>}
    {tab === "users" && <LazyView label="User administration"><UserAdministration organization={organization}
      onRefresh={onRefresh} onAuthLost={onAuthLost} /></LazyView>}
    {tab === "invitations" && <><BatchInvitations organizationId={organization.id} owner={organization.role === "owner"}
      mailEnabled={mail.enabled} workerRunning={mail.worker_running} invitations={invitations}
      onChanged={() => { void reload(); onRefresh(); }} /><form onSubmit={(event) => { event.preventDefault(); void action(async () => {
      const useMail = sendEmail && mail.enabled;
      if (useMail && (!inviteAttempt.current || inviteAttempt.current.email !== email || inviteAttempt.current.role !== role)) {
        inviteAttempt.current = { email, role, client_id: crypto.randomUUID() };
      }
      const body = useMail ? { ...inviteAttempt.current!, send_email: true } : { email, role };
      const invite = await request<Invitation & { token: string }>(root + "/invitations", { method: "POST", body });
      setLink(window.location.origin + "/#invite=" + encodeURIComponent(invite.token)); setEmail("");
      inviteAttempt.current = null;
    }); }}><label>Invite email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label>Invitation role<select value={role} onChange={(event) => setRole(event.target.value)}><option>member</option><option>viewer</option>{organization.role === "owner" && <option>admin</option>}</select></label>
      {mail.enabled ? <><label className="org-invitation-email-toggle"><input type="checkbox" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} />Send invitation by email</label>
        <small>Installation limit: {mail.daily_limit} emails per rolling day, shared with verification and password recovery.{!mail.worker_running && " Email worker is not running; invitations will remain queued."}</small></>
        : <p className="org-help">Email is not configured. Create a link to share directly.</p>}
      <button className="org-primary" disabled={busy}>Create invitation</button></form>
      {link && <label className="org-invite-link">Invitation link<input value={link} readOnly onFocus={(event) => event.target.select()} />
        <button type="button" onClick={() => void navigator.clipboard.writeText(link).catch(() => setError("Could not copy; select the link and copy manually."))}>Copy link</button>
        <small>Share privately. It expires after seven days. A shared invitation does not verify inbox ownership.</small></label>}
      <InvitationDeliveryProgress invitations={invitations} />
      <ul className="org-admin-list">{invitations.map((invite) => <li key={invite.id}><div><strong>{invite.email}</strong><small>{invite.role} · {invite.accepted_at ? "Joined organization" : invite.revoked_at ? "Revoked" : invite.expires_at * 1000 <= Date.now() ? "Expired" : "Pending"}</small></div>
        <small>{invitationEmailLabel(invite)}</small>
        {!invite.accepted_at && !invite.revoked_at && mail.enabled && <button disabled={busy} onClick={() => void action(async () => {
          const client_id = resendAttempts.current[invite.id] ??= crypto.randomUUID();
          const next = await request<Invitation & { token: string }>(root + "/invitations/" + invite.id + "/resend", {
            method: "POST", body: { client_id },
          }); delete resendAttempts.current[invite.id]; setLink(window.location.origin + "/#invite=" + encodeURIComponent(next.token));
        })}>New link and email</button>}
        {!invite.accepted_at && !invite.revoked_at && <button disabled={busy} onClick={() => { if (window.confirm("Revoke this invitation? The link will no longer work.")) void action(() => request(root + "/invitations/" + invite.id, { method: "DELETE" })); }}>Revoke</button>}
      </li>)}</ul></>}
    {tab === "ai" && <div className="org-admin-ai"><section><header className="org-admin-section-heading"><div><h3>OpenRouter keys</h3>
      <p>Multiple keys can be stored. New requests use the newest active key; secret values are never returned.</p></div>
      {!keyFormOpen && <button disabled={busy} onClick={() => { setKeyLabel(""); setKeyValue(""); setKeyFormOpen(true); }}>+ Add key</button>}</header>
      {keyFormOpen && <form className="org-key-form" autoComplete="off" onSubmit={(event) => { event.preventDefault(); void action(async () => {
        await request(root + "/provider-keys", { method: "POST", body: {
          label: keyLabel, key: keyValue,
        } }); setKeyValue(""); setKeyLabel(""); setKeyFormOpen(false);
      }); }}><header><div><h4>Add an OpenRouter key</h4><small>This creates a new stored key; it does not replace one listed below.</small></div>
        <button type="button" disabled={busy} onClick={() => { setKeyLabel(""); setKeyValue(""); setKeyFormOpen(false); }}>Cancel</button></header>
        <label>Key label<input required disabled={busy} name="reasoning-key-label" placeholder="For example, Primary" maxLength={200} autoComplete="off"
          value={keyLabel} onChange={(event) => setKeyLabel(event.target.value)} /></label>
        <label>OpenRouter API key<input type="password" required disabled={busy} name="reasoning-new-openrouter-key" placeholder="Paste a new OpenRouter key" minLength={8} maxLength={4096}
          autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={keyValue} onChange={(event) => setKeyValue(event.target.value)} /></label>
        <p className="org-help">Keys can use any available OpenRouter model or router. OpenRouter key limits and routing policy apply. Set a daily spending limit on the key in OpenRouter.</p>
        <p className="org-help">Enabled by default. Adding the key replaces the model allowlist with the current text-to-text catalog; you can narrow it below.</p>
        <button className="org-primary" disabled={busy}>{busy ? "Adding…" : "Add OpenRouter key"}</button></form>}
      {!keys.length && <p className="org-help">No OpenRouter keys are stored.</p>}
      <ul className="org-admin-list">{keys.map((key) => <li key={key.id}><div><strong>{key.label}</strong><small>{key.provider} · {key.fingerprint} · {key.disabled_at ? "Disabled" : "Active"}</small></div>
        {!key.disabled_at && <button disabled={busy} onClick={() => { if (window.confirm("Disable this stored key? Add a replacement first if needed. This does not revoke the upstream OpenRouter credential.")) void action(() => request(root + "/provider-keys/" + key.id, { method: "DELETE" })); }}>Disable</button>}
      </li>)}</ul><ProviderKeyUsage key={keys.map(key => key.id).join(",")} organizationId={organization.id} /></section><section><h3>Daily spending limit</h3>
      <p className="org-help">OpenRouter enforces spending limits. Set this organization's dedicated key to a daily limit in
        <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer"> OpenRouter key settings ↗</a>.
        The bar beside Reasoning shows the active key's daily spend and limit for everyone in this organization.
        Reusing a key shares its allowance across organizations. Automatic credit top-ups do not reset that allowance.</p>
    </section></div>}
  </Dialog>;
}

/** The signed-in workspace; the shell owns the session check, sign-in, and pending invitation/verification links. */
export function OrganizationApp({ user, onAccount, onAuthenticated, onSignedOut, invitation, onInvitation: setInvitation,
  verificationToken, onVerificationToken: setVerificationToken, sessionOrganization = null }: {
  user: Account; onAccount: (account: Account) => void; onAuthenticated: (session: Session) => Promise<void>; onSignedOut: (message?: string) => void;
  invitation: string; onInvitation: (token: string) => void; verificationToken: string; onVerificationToken: (token: string) => void;
  sessionOrganization?: string | null;
}) {
  const [pairCode, setPairCode] = useState(() => typeof window === "undefined" ? undefined : new URLSearchParams(window.location.search).get("bot_connect") ?? undefined);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [workspace, setWorkspace] = useState<{ organization: string | null; view: string | null; topic?: string; project?: string; message?: string }>(() => {
    const query = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    return { organization: query.get("organization"), view: query.get("view"), topic: query.get("topic") ?? undefined, project: query.get("project") ?? undefined,
      message: query.get("message") ?? undefined };
  });
  const [organizationId, setOrganizationId] = useState<string | null>(workspace.organization ?? sessionOrganization);
  const [hierarchy, setHierarchy] = useState<Hierarchy>(EMPTY_HIERARCHY);
  const [navigationUsage, setNavigationUsage] = useState<NavigationUsage>();
  const [members, setMembers] = useState<Member[]>([]);
  const [selection, setSelection] = useState<{ topic: string; anchor: number | null; message?: string } | null>(null);
  // A topic or project link is checked against the reader's hierarchy once it loads.
  const [linkNotice, setLinkNotice] = useState("");
  const pendingLink = useRef<{ organization: string | null; topic?: string; project?: string } | null>(
    !workspace.view && (workspace.topic || workspace.project) ? { organization: workspace.organization, topic: workspace.topic,
      project: workspace.topic ? undefined : workspace.project } : null);
  const loadedHierarchy = useRef<{ organization: string; tree: Hierarchy } | null>(null);
  const checkLink = (organization: string, tree: Hierarchy) => {
    const link = pendingLink.current;
    if (!link || (link.organization && link.organization !== organization)) return;
    pendingLink.current = null;
    const available = link.topic ? tree.topics.some(item => item.id === link.topic) : !link.project || tree.projects.some(item => item.id === link.project);
    setLinkNotice(available ? "" : UNAVAILABLE_LINK);
  };
  const [direct, setDirect] = useState<string | null>(null);
  const [directConversations, setDirectConversations] = useState<DirectConversation[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  // Each topic's files waiting to be sent, kept beside its draft so an upload that finishes later lands in its own topic.
  const [composerFiles, setComposerFiles] = useState<Record<string, PendingFile[]>>({});
  const [modelAttempts, setModelAttempts] = useState<Record<string, PendingModelAttempt | undefined>>({});
  const [computeAttempts, setComputeAttempts] = useState<Record<string, ComputeAttempt | undefined>>({});
  const [workflowAttempts, setWorkflowAttempts] = useState<Record<string, WorkflowAttempt | undefined>>({});
  const [workflowExecutionAttempts, setWorkflowExecutionAttempts] = useState<Record<string, WorkflowExecutionAttempt | undefined>>({});
  const [creation, setCreation] = useState<Creation | null>(null);
  const [creationParent, setCreationParent] = useState<string | undefined>();
  const [entitySettings, setEntitySettings] = useState<{ kind: "project" | "channel" | "topic"; id: string } | null>(null);
  const [admin, setAdmin] = useState(false);
  const [information, setInformation] = useState<"user" | "organization" | null>(null);
  const [tool, setTool] = useState<"knowledge" | "prices" | "usage" | "bots" | null>(pairCode ? "bots" : null);
  const [knowledgeView, setKnowledgeView] = useState<KnowledgeView | null>(["ledger", "bibliography", "journal"].includes(workspace.view ?? "") ? workspace.view as KnowledgeView : null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [topicMenuSlot, setTopicMenuSlot] = useState<HTMLDivElement | null>(null);
  const [directJump, setDirectJump] = useState<MessageJump | null>(null);
  const [helpOpen, setHelpOpen] = useState(() => new URLSearchParams(window.location.search).get("view") === "help");
  useEffect(() => {
    const changed = () => { const query = new URLSearchParams(window.location.search), view = query.get("view");
      const topicId = query.get("topic") ?? undefined, projectId = query.get("project") ?? undefined, message = query.get("message") ?? undefined;
      setWorkspace({organization:query.get("organization"),view,topic:topicId,project:projectId,message});
      setKnowledgeView(["ledger", "bibliography", "journal"].includes(view ?? "") ? view as KnowledgeView : null);
      if(query.get("organization")) setOrganizationId(query.get("organization"));
      const loaded = loadedHierarchy.current, sameOrganization = loaded && (!query.get("organization") || query.get("organization") === loaded.organization);
      const linked = topicId ?? (projectId && !view && sameOrganization ? projectTopic(loaded.tree, projectId) : undefined);
      // A link followed from Administration, such as a feedback report's topic, closes it to show the topic.
      if (linked) { setHelpOpen(false); setAdmin(false); setSearch(""); setSelection({ topic: linked, anchor: null, message: topicId ? message : undefined }); }
      if (!view && (topicId || projectId)) {
        pendingLink.current = { organization: query.get("organization"), topic: topicId, project: topicId ? undefined : projectId };
        if (sameOrganization) checkLink(loaded.organization, loaded.tree);
      }
    };
    window.addEventListener("popstate", changed); return () => window.removeEventListener("popstate", changed);
  }, []);
  const [navOpen, setNavOpen] = useState(() => typeof window !== "undefined" && window.innerWidth > 700);
  const [toolbarOpen, setToolbarOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 600);
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 600px)");
    const update = () => setToolbarOpen(!phone.matches);
    update(); phone.addEventListener("change", update);
    return () => phone.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    let narrow = window.innerWidth <= 700;
    const resize = () => {
      const next = window.innerWidth <= 700;
      if (next !== narrow) { narrow = next; setNavOpen(!next); }
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const [presenceOpen, setPresenceOpen] = useState(() => typeof window !== "undefined" && window.innerWidth > 1100);
  // Whether your private side chat is open is kept per topic with your account; a choice made here shows at once.
  const [sideChatChoices, setSideChatChoices] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1100px)");
    const closeOnNarrowScreen = () => { if (narrow.matches) setPresenceOpen(false); };
    narrow.addEventListener("change", closeOnNarrowScreen);
    return () => narrow.removeEventListener("change", closeOnNarrowScreen);
  }, []);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [online, setOnline] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const organization = organizations.find((item) => item.id === organizationId);
  const canCreate = Boolean(organization && organization.role !== "viewer");
  const canCreateOrganization = organizations.some((item) => item.role === "owner");
  // An open direct conversation replaces the selected topic in the main view.
  const directConversation = directConversations.find(item => item.id === direct);
  const topic = direct ? undefined : hierarchy.topics.find((item) => item.id === selection?.topic);
  const channel = hierarchy.channels.find((item) => item.id === topic?.channel_id);
  const selectedProject = hierarchy.projects.find((item) => item.id === channel?.project_id);
  const canWriteSelected = Boolean(organization && (organization.role !== "viewer" || selectedProject?.project_role === "owner"));
  const topicState = topic ? hierarchy.topic_state.find(item => item.topic_id === topic.id) : undefined;
  const sideChatOpen = Boolean(topic && (sideChatChoices[topic.id] ?? topicState?.side_chat_open));
  const setSideChatOpen = (open: boolean) => {
    if (!organization || !topic) return;
    const id = topic.id;
    setSideChatChoices(current => ({ ...current, [id]: open }));
    void request(topicPath(organization.id, id) + "/side-chat", { method: "PUT", body: { open } }).catch(cause => {
      setSideChatChoices(current => ({ ...current, [id]: !open }));
      if (cause instanceof ApiError && cause.status === 401) authLost(); else setError(errorMessage(cause));
    });
  };
  const draftKey = user && organization && topic ? user.id + "/" + organization.id + "/" + topic.id : "";
  const draft = drafts[draftKey] ?? { text: "", clientId: "", attempted: false };
  const preferenceRefresh = useCallback(() => setRefresh((value) => value + 1), []);
  // Where a bug report was written, by identifiers only; a direct conversation is never named.
  // A report links the open topic by its ID; a direct conversation is never named.
  const describeView = () => ({ topic: !knowledgeView && !direct && topic ? topic.id : undefined, view: [
    knowledgeView ? "knowledge " + knowledgeView : direct ? "direct message" : topic ? `topic ${KIND_SYMBOL[topic.kind]} ${topic.id}` : "no topic open",
    ...(organization ? ["organization " + organization.id] : []),
    ...[admin && "Administration", tool && { knowledge: "Knowledge", prices: "Model capabilities", usage: "Usage and energy", bots: "My bots" }[tool],
      information && "Information", helpOpen && "Help", shortcutsOpen && "Keyboard shortcuts", entitySettings && entitySettings.kind + " settings",
    ].filter(Boolean).map(name => "open: " + name),
  ].join(" · ") });
  const beginCreation = (kind: Creation, parentId?: string) => { setCreationParent(parentId); setCreation(kind); };
  // Signing out unmounts this workspace, which discards drafts, retained attempts, and shared reads.
  const authLost = onSignedOut;

  useEffect(() => {
    if (![...Object.values(computeAttempts), ...Object.values(workflowAttempts), ...Object.values(workflowExecutionAttempts)].some(Boolean)) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [computeAttempts, workflowAttempts, workflowExecutionAttempts]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    void sharedRequest<Organization[]>("/organizations", { maxAge: 2000, signal: controller.signal }).then((items) => {
      setOrganizations(items); setOrganizationId((current) => workspace.organization ?? (items.some((item) => item.id === current) ? current : items[0]?.id ?? null));
    }).catch((cause) => { if (!aborted(cause)) setError(errorMessage(cause)); });
    return () => controller.abort();
  }, [user?.id]);

  const listRound = useRef(0);
  useEffect(() => { listRound.current = 0; }, [user?.id, organizationId]);
  useEffect(() => {
    if (!user || !organizationId) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      // Unread state in the hierarchy refreshes every round, including after a read or preference change;
      // membership and organization lists change rarely and refresh every third round.
      const lists = listRound.current++ % 3 === 0;
      try {
        const [, people, orgs] = await Promise.all([
          sharedRequest<Hierarchy>(organizationPath(organizationId) + "/hierarchy", { maxAge: 1000, signal: controller.signal }).then(tree => {
            if (controller.signal.aborted) return tree;
            setHierarchy(current => unchanged(current, tree));
            loadedHierarchy.current = { organization: organizationId, tree }; checkLink(organizationId, tree);
            setDirectConversations(current => unchanged(current, tree.direct_conversations ?? []));
            setSelection((current) => {
              if (current && tree.topics.some(item => item.id === current.topic)) return current;
              const saved = workspace.topic ?? (workspace.project && !workspace.view ? projectTopic(tree, workspace.project) : undefined)
                ?? readNavigation(user.id, organizationId).topic;
              const initial = tree.topics.find(item => item.id === saved) ?? tree.topics[0];
              return initial ? { topic: initial.id, anchor: null, message: initial.id === workspace.topic ? workspace.message : undefined } : null;
            });
            return tree;
          }),
          lists ? sharedRequest<Member[]>(organizationPath(organizationId) + "/members", { maxAge: 2000, signal: controller.signal }) : null,
          lists ? sharedRequest<Organization[]>("/organizations", { maxAge: 2000, signal: controller.signal }) : null,
        ]);
        if (controller.signal.aborted) return;
        if (people) setMembers(current => unchanged(current, people));
        if (orgs) setOrganizations(current => unchanged(current, orgs));
        setOnline(true);
      } catch (cause) {
        if (aborted(cause)) return;
        if (cause instanceof ApiError && cause.status === 401) { authLost(); return; }
        if (cause instanceof ApiError && cause.status === 404) {
          setHierarchy(EMPTY_HIERARCHY); setMembers([]); setSelection(null); setOrganizationId(null); setOrganizations([]); setAdmin(false);
        }
        setOnline(false); setError(errorMessage(cause));
      }
      if (!controller.signal.aborted) timer = schedulePoll(poll, 4000, controller.signal);
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [user?.id, organizationId, refresh, authLost]);

  useEffect(() => {
    if (!user || !organizationId) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const spend = await request<NavigationUsage>(organizationPath(organizationId) + "/navigation-usage", { signal: controller.signal });
        if (!controller.signal.aborted) setNavigationUsage(spend);
      } catch (cause) {
        if (aborted(cause)) return;
        if (cause instanceof ApiError && cause.status === 401) { authLost(); return; }
        setError(errorMessage(cause));
      }
      if (!controller.signal.aborted) timer = schedulePoll(poll, 15000, controller.signal);
    };
    void poll(); return () => { controller.abort(); clearTimeout(timer); };
  }, [user?.id, organizationId, refresh, authLost]);

  useEffect(() => {
    if (user && organizationId && selection && hierarchy.topics.some(item => item.id === selection.topic)) {
      saveNavigation(user.id, organizationId, { topic: selection.topic });
    }
  }, [user?.id, organizationId, selection?.topic, hierarchy.topics]);

  useEffect(() => {
    if (!draftKey || drafts[draftKey]) return;
    setDrafts((existing) => initializeDraft(existing, draftKey));
  }, [draftKey]);

  useEffect(() => {
    if (!search.trim() || !organizationId) { setResults(null); setSearching(false); return; }
    const controller = new AbortController(); setSearching(true);
    const timer = setTimeout(() => {
      void request<SearchResult[]>(organizationPath(organizationId) + "/search?q=" + encodeURIComponent(search), { signal: controller.signal })
        .then(setResults).catch((cause) => { if (!aborted(cause)) setError(errorMessage(cause)); })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [search, organizationId]);

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      const input = event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === "?" && !input && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (helpOpen) setHelpOpen(false); else setShortcutsOpen(open => !open);
        return;
      }
      if (event.target instanceof HTMLElement && event.target.closest("dialog")) return;
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === "p") {
        event.preventDefault(); setPresenceOpen(open => !open); return;
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "b") {
        event.preventDefault(); setNavOpen(open => !open); return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); const menu = searchInput.current?.closest("details"); if (menu) menu.open = true; searchInput.current?.focus();
      }
      if (creation || admin) return;
      if (event.key === "Escape") { setSearch(""); setResults(null); }
      // Alt+Shift+arrows step through mentions and replies inside the topic instead.
      if (event.altKey && !event.shiftKey && ["ArrowUp", "ArrowDown"].includes(event.key) && hierarchy.topics.length) {
        event.preventDefault();
        const index = hierarchy.topics.findIndex((item) => item.id === selection?.topic);
        const next = (index + (event.key === "ArrowDown" ? 1 : -1) + hierarchy.topics.length) % hierarchy.topics.length;
        setSelection({ topic: hierarchy.topics[next].id, anchor: null }); setDirect(null); setSearch("");
      }
    };
    window.addEventListener("keydown", keyboard); return () => window.removeEventListener("keydown", keyboard);
  }, [hierarchy.topics, selection, creation, admin, helpOpen]);

  // Reference names come only from the server's access-checked resolution, refreshed after hierarchy changes
  // such as renames and membership changes; the writer's own hierarchy supplies `#` completion.
  const references = useMemo(() => organizationId ? new ReferenceResolver(organizationId) : null, [organizationId]);
  const structure = useMemo(() => JSON.stringify([hierarchy.projects, hierarchy.channels, hierarchy.topics]), [hierarchy]);
  const referenceTargets = useMemo(() => referenceCandidates(hierarchy), [structure]);
  const seenStructure = useRef(structure);
  useEffect(() => { if (seenStructure.current !== structure) references?.invalidate(); seenStructure.current = structure; }, [structure, references]);

  const authenticated = async (session: Session) => {
    await onAuthenticated(session); setError("");
    if (session.organization_id) setOrganizationId(workspace.organization ?? session.organization_id);
  };

  // Once the conversation has shown a linked message, the address keeps only its topic.
  const dropMessageLink = (id: string) => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("message") !== id) return;
    url.searchParams.delete("message");
    window.history.replaceState(window.history.state, "", url);
  };
  const select = (id: string, anchor: number | null = null, message?: string) => {
    setHelpOpen(false);
    const url = new URL(window.location.href);
    if (knowledgeView || url.searchParams.get("topic") !== id) {
      setKnowledgeView(null); url.searchParams.delete("view"); url.searchParams.delete("project");
      url.searchParams.delete("account_revision"); url.searchParams.delete("claim"); url.searchParams.delete("message");
      url.searchParams.set("organization", organizationId!); url.searchParams.set("topic", id);
      if (message) url.searchParams.set("message", message);
      window.history.pushState(null, "", url);
    }
    setWorkspace(current=>({...current,topic:id,view:null,project:undefined,message:undefined}));
    setSelection({ topic: id, anchor, message }); setDirect(null);
    if (window.innerWidth <= 700) setNavOpen(false);
    setSearch(""); setResults(null);
  };
  const showDirect = (id: string) => {
    setHelpOpen(false); setKnowledgeView(null); setDirect(id); setSearch(""); setResults(null);
    if (window.innerWidth <= 700) setNavOpen(false);
    // On narrow screens the People panel covers the conversation it just opened.
    if (window.innerWidth <= 1100) setPresenceOpen(false);
  };
  // Shown on the People toggle, so unread direct messages are visible while the panel is closed.
  const directTotal = directUnreadTotal(directConversations);
  const unreadTopics = hierarchy.topic_state.reduce((sum, state) => sum + (state.subscribed ? state.unread_count : 0), 0);
  // Mentions of you and replies to you count in every topic, followed or not; the header names them and the navigation
  // button carries their total while the sidebar is closed.
  const forYouMentions = hierarchy.topic_state.reduce((sum, state) => sum + (state.unread_mention_count ?? 0), 0);
  const forYouReplies = hierarchy.topic_state.reduce((sum, state) => sum + (state.unread_reply_count ?? 0), 0);
  const forYouTotal = forYouMentions + forYouReplies;
  const [revealForYou, setRevealForYou] = useState(0);
  const openDirect = (memberId: string) => {
    const existing = directConversations.find(item => item.other_user.id === memberId);
    if (existing) { showDirect(existing.id); return; }
    if (!organization) return;
    void request<DirectConversation>(directPath(organization.id), { method: "POST", body: { user_id: memberId } }).then(created => {
      setDirectConversations(current => [created, ...current.filter(item => item.id !== created.id)]); showDirect(created.id);
    }).catch(cause => { if (cause instanceof ApiError && cause.status === 401) authLost(); else setError(errorMessage(cause)); });
  };
  const switchOrganization = (id: string) => {
    setHelpOpen(false);
    setOrganizationId(id || null); setHierarchy(EMPTY_HIERARCHY); setMembers([]); setSelection(null); setDirect(null); setDirectConversations([]); setSearch(""); setResults(null); setError(""); setAdmin(false); setCreation(null); setCreationParent(undefined);
    setInformation(null); setTool(pairCode ? "bots" : null); setEntitySettings(null);
    setNavigationUsage(undefined);
    setKnowledgeView(null);
    setWorkspace({organization:id || null, view:null,topic:undefined,project:undefined});
    window.history.replaceState(null,"",id ? "/organization.html?organization="+encodeURIComponent(id) : "/organization.html");
  };
  const openKnowledge = (view: KnowledgeView) => { setHelpOpen(false); setKnowledgeView(view); setWorkspace(current=>({...current,view,topic:topic?.id,project:undefined})); setSearch(""); setResults(null);
    const query = new URLSearchParams({ organization: organizationId!, view }); if (topic) query.set("topic", topic.id);
    window.history.pushState(null, "", "/organization.html?" + query); };
  return <ReferenceContext.Provider value={references}><MentionSelf.Provider value={user.id}><div className={"org-app org-tree-tone-" + Math.max(0, hierarchy.topics.filter(value => value.channel_id === topic?.channel_id).findIndex(value => value.id === topic?.id)) % 4}>
    {/* With the sidebar open, the bar splits at the sidebar's edge so the room name starts where the chat does. */}
    <header className="org-appbar org-topic-color"><div className={"org-appbar-brand" + (navOpen ? " org-appbar-brand-open" : "")}><button type="button" className="org-icon-button org-nav-toggle" aria-label="Toggle project navigation"
      title={"Toggle project navigation · Ctrl/⌘B" + (forYouTotal && !navOpen ? ` · ${forYouTally(forYouMentions, forYouReplies)} for you` : "")}
      aria-controls="org-project-navigation" aria-expanded={navOpen} aria-describedby={forYouTotal && !navOpen ? "org-nav-for-you" : undefined} onClick={() => setNavOpen(open => !open)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></svg>
      {forYouTotal > 0 && !navOpen && <span className="org-nav-for-you" aria-hidden="true">{forYouTotal > 99 ? "99+" : forYouTotal}</span>}</button>
      {forYouTotal > 0 && !navOpen && <span id="org-nav-for-you" className="org-visually-hidden">{forYouTally(forYouMentions, forYouReplies)} for you</span>}
      <Brand />{organizationId && <ProviderDailySpend key={organizationId} organizationId={organizationId} onAuthLost={authLost} />}</div>
      {knowledgeView ? <h1 className="org-workspace-title">{knowledgeView === "journal" ? "Research blog editor" : knowledgeView === "ledger" ? "Ledger" : "Bibliography"}</h1>
        : directConversation && organization ? <DirectTitle key={directConversation.id} organizationId={organization.id} conversation={directConversation} members={members}
          userId={user.id} onChanged={preferenceRefresh} onAuthLost={authLost} onShowMessage={target => setDirectJump(previous => ({ ...target, nonce: (previous?.nonce ?? 0) + 1 }))}
          onBotSettings={() => setTool("bots")} />
        : organization && topic && <TopicBreadcrumb channel={channel} topic={topic} researchSlot={setTopicMenuSlot}
        subscribed={hierarchy.topic_state.find((item) => item.topic_id === topic.id)?.subscribed !== false}
        onFollow={() => void request(topicPath(organization.id, topic.id) + "/subscription", { method: "PUT", body: {
          subscribed: hierarchy.topic_state.find((item) => item.topic_id === topic.id)?.subscribed === false,
        } }).then(preferenceRefresh).catch((cause) => {
          if (cause instanceof ApiError && cause.status === 401) authLost(); else setError(errorMessage(cause));
        })}
        onSettings={organization.role === "owner" || organization.role === "admin" || selectedProject?.project_role === "owner"
          ? () => setEntitySettings({ kind: "topic", id: topic.id }) : undefined}
        onCopyLink={() => void navigator.clipboard.writeText(topicLink(window.location.origin, organization.id, topic.id))
          .catch(() => setError("Could not copy the topic link."))} />}
      <details className="org-toolbar-actions" open={toolbarOpen} onToggle={event => {
        if (event.target === event.currentTarget) setToolbarOpen(window.innerWidth > 600 || event.currentTarget.open);
      }}><summary aria-label="More topic actions" title="More topic actions">⋯</summary><div className="org-toolbar-content">
      <label className="org-search"><span className="org-visually-hidden">Search organization messages</span><input ref={searchInput} type="search" placeholder="Search messages · ⌘K" value={search} maxLength={200} disabled={!organization}
        onChange={(event) => setSearch(event.target.value)} /></label>
      <div className="org-toolbar-icons"><ThemeToggle />{organization && <button className="org-icon-button org-presence-toggle"
        aria-label={"Show online people and bots" + (directTotal ? `, ${directTotal} unread direct messages` : "")}
        title={directTotal ? `People · ${directTotal} unread direct messages` : "People"} aria-expanded={presenceOpen}
        onClick={() => setPresenceOpen((value) => !value)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6M21 21v-3a6 6 0 0 0-3-5"/></svg>
        {directTotal > 0 && <span className="org-unread org-presence-unread" aria-hidden="true">{directTotal}</span>}</button>}
      {organization && topic?.kind === "beta" && <button type="button" className="org-icon-button org-side-chat-toggle" aria-label="Side chat"
        title="Side chat · ask the model privately" aria-expanded={sideChatOpen} onClick={() => setSideChatOpen(!sideChatOpen)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h8A2.5 2.5 0 0 1 16 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3A2.5 2.5 0 0 1 3 10.5z" />
          <path d="M19 8.5h.5A1.5 1.5 0 0 1 21 10v5.5a1.5 1.5 0 0 1-1.5 1.5H19v3l-3.5-3H12a1.5 1.5 0 0 1-1.5-1.5V16" /></svg></button>}
      {organization && topic && <TopicCopyButton key={organization.id + "/" + topic.id} organizationId={organization.id} topicId={topic.id} onAuthLost={authLost} />}
      {organization && <KnowledgeLinks organizationId={organization.id} topicId={topic?.id} onOpen={openKnowledge} onIntent={() => void loadKnowledgeWorkspace().catch(() => { /* The workspace view reports load failures. */ })} />}
      <WhatsNew />
      <a className="org-icon-button" href="/organization.html?view=help" aria-label="Help" title="Help" onClick={event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); setHelpOpen(value => !value);
      }}>?</a></div>
      </div></details>
    </header>
    {error && <div className="org-banner" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError("")}>×</button></div>}
    {linkNotice && <div className="org-banner" role="status">{linkNotice}<button aria-label="Dismiss notice" onClick={() => setLinkNotice("")}>×</button></div>}
    {verificationToken && <VerifyEmailBanner token={verificationToken} onDone={() => {
      setVerificationToken(""); window.history.replaceState(null, "", window.location.pathname + window.location.search);
      void request<Account>("/auth/me").then(onAccount).catch(cause => setError(errorMessage(cause)));
    }} />}
    {invitation && <InvitationBanner key={invitation} token={invitation} email={user.email}
      onAccepted={async session => { await authenticated(session); setRefresh(value => value + 1); }} onDismiss={() => setInvitation("")} />}
    <div className="org-body">
      {navOpen && <button className="org-nav-backdrop" aria-label="Close project navigation" onClick={() => setNavOpen(false)} />}
      <aside id="org-project-navigation" hidden={!navOpen} className={"org-sidebar " + (navOpen ? "org-sidebar-open" : "")}>
        {/* Like the People header: the organization, a summary line, then actions. */}
        <header><div className="org-sidebar-title"><strong className="org-organization-name" title={organization?.name}>{organization?.name ?? "Organizations"}</strong>
          {organization && <small>{[organization.role, hierarchy.projects.length + (hierarchy.projects.length === 1 ? " project" : " projects"),
            unreadTopics ? unreadTopics + " unread" : ""].filter(Boolean).join(" · ")}</small>}
          {organization && forYouTotal > 0 && <button type="button" className="org-for-you-total" title="Show where in the projects"
            aria-label={`${forYouTally(forYouMentions, forYouReplies)} for you: show where`} onClick={() => setRevealForYou(value => value + 1)}>
            {forYouTally(forYouMentions, forYouReplies)}</button>}</div>
          <span className="org-sidebar-heading-actions"><span role="status" className={online ? "org-connected" : "org-offline"}>{online ? "" : "Offline"}</span>
          {canCreate && <button type="button" className="org-tree-add org-sidebar-action" aria-label="New project" title="New project" onClick={() => beginCreation("project")}><HeaderIcon name="plus" /></button>}
          {organization && <button type="button" className="org-sidebar-action" aria-label="Organization information" title="Organization information"
            onClick={() => setInformation("organization")}><HeaderIcon name="more" /></button>}</span></header>
        <TopicNavigation key={user.id + "/" + organizationId} hierarchy={hierarchy} organizationId={organizationId ?? undefined} userId={user.id} usage={navigationUsage} selected={direct ? null : selection?.topic ?? null} canCreate={canCreate}
          canManageOrganization={Boolean(organization && ["owner", "admin"].includes(organization.role))} onSelect={(id) => select(id)}
          onCreateChannel={(projectId) => beginCreation("channel", projectId)} onCreateTopic={(channelId) => beginCreation("topic", channelId)}
          onProjectSettings={(id) => setEntitySettings({ kind: "project", id })} onChannelSettings={(id) => setEntitySettings({ kind: "channel", id })}
          onTopicSettings={(id) => setEntitySettings({ kind: "topic", id })} reveal={revealForYou} />
        {!hierarchy.projects.length && organization && <p className="org-tree-empty">{organization.role === "viewer" ? "Projects will appear here." : "Create a project to begin."}</p>}
        <footer><div className="org-account-row"><AccountMenu user={user} organization={organization} organizations={organizations} canCreateOrganization={canCreateOrganization}
          onSwitch={switchOrganization} onAccount={() => setInformation("user")} onOrganization={() => setInformation("organization")}
          onAdmin={() => setAdmin(true)} onCreate={() => beginCreation("organization")} onKnowledge={() => setTool("knowledge")} onBots={() => setTool("bots")}
          onModels={() => setTool("prices")} onUsage={() => setTool("usage")}
          onShortcuts={() => setShortcutsOpen(true)}
          onSignOut={() => void request("/auth/logout", { method: "POST", body: {} }).then(() => authLost()).catch((cause) => setError(errorMessage(cause)))} />
          {organization && <FeedbackButton organization={organization} onAuthLost={authLost} describeView={describeView} />}</div></footer>
      </aside>
      <main className="org-main">
        {helpOpen ? <LazyView label="Help"><HelpPage onClose={() => setHelpOpen(false)} /></LazyView> : knowledgeView && organization ? <MediaScope.Provider value={{ organizationId: organization.id }}><LazyView label="Research workspace"><KnowledgeWorkspace key={organization.id + knowledgeView} organization={organization} hierarchy={hierarchy} view={knowledgeView}
          embedded initialTopicId={workspace.topic ?? topic?.id} initialProjectId={workspace.project} onAuthLost={authLost} /></LazyView></MediaScope.Provider> : searching || results !== null ? <section className="org-search-results"><header><h1>Search messages</h1><button onClick={() => setSearch("")}>Close search</button></header>
          {searching ? <p role="status">Searching…</p> : !results?.length ? <p>No matching messages.</p> : <ol>{results.map((result) => <li key={result.id}><button onClick={() => select(result.topic_id, null, result.id)}>
            <small>{result.project_name} / #{result.channel_name} / {KIND_SYMBOL[result.topic_kind]}-{result.topic_name}</small>
            <p><ReferenceText text={mentionText(result.content, members)} /></p></button></li>)}</ol>}
        </section> : organization && directConversation ? <LazyView label="Direct messages"><DirectConversationView key={organization.id + "/" + directConversation.id}
          organizationId={organization.id} conversation={directConversation} user={user} members={members} canWrite={canCreate}
          jump={directJump?.conversation === directConversation.id ? directJump : undefined}
          onChanged={preferenceRefresh} onAuthLost={authLost} /></LazyView> : organization && topic ? <Conversation key={organization.id + "/" + topic.id + "/" + selection?.anchor + "/" + (selection?.message ?? "")} organizationId={organization.id} topic={topic} members={members} user={user}
          focus={selection?.message} onLinkSeen={dropMessageLink} referenceTargets={referenceTargets} menuTarget={topicMenuSlot}
          canWrite={canWriteSelected} canManage={["owner", "admin"].includes(organization.role)} draft={draft}
          modelAttempt={modelAttempts[draftKey]} onModelAttempt={(value) => setModelAttempts((existing) => ({ ...existing, [draftKey]: value }))}
          computeAttempt={computeAttempts[draftKey]} onComputeAttempt={(value) => setComputeAttempts((existing) => ({ ...existing, [draftKey]: value }))}
          workflowAttempt={workflowAttempts[draftKey]} onWorkflowAttempt={(value) => setWorkflowAttempts((existing) => ({ ...existing, [draftKey]: value }))}
          workflowExecutionAttempt={workflowExecutionAttempts[draftKey]} onWorkflowExecutionAttempt={(value) => setWorkflowExecutionAttempts((existing) => ({ ...existing, [draftKey]: value }))}
          updateDraft={(value) => setDrafts((existing) => ({ ...existing, [draftKey]: value }))}
          files={composerFiles[draftKey] ?? []}
          changeFiles={change => setComposerFiles(existing => ({ ...existing, [draftKey]: change(existing[draftKey] ?? []) }))} anchor={selection?.anchor ?? null} onPreference={preferenceRefresh}
          onForked={(id) => { void request<Hierarchy>(organizationPath(organization.id) + "/hierarchy").then((tree) => {
            setHierarchy(tree); select(id); preferenceRefresh();
          }).catch((cause) => setError(errorMessage(cause))); }} onAuthLost={authLost}
          sideChat={sideChatOpen} onCloseSideChat={() => setSideChatOpen(false)} onOpenSideChat={() => setSideChatOpen(true)}
          readThrough={topicState?.last_read_sequence ?? 0} />
          : <section className="org-empty"><h1>{organization ? "A place to reason together" : "Choose or create an organization"}</h1>
            <p>{organization ? "Projects hold channels, and channels hold focused conversations." : "Organizations keep their own conversations, members, and provider keys."}</p>
            {canCreate && <button onClick={() => hierarchy.channels.length ? beginCreation("topic", hierarchy.channels[0].id)
              : hierarchy.projects.length ? beginCreation("channel", hierarchy.projects[0].id) : beginCreation("project")}>Create {hierarchy.channels.length ? "a topic" : hierarchy.projects.length ? "a channel" : "a project"}</button>}
            {!organization && canCreateOrganization && <button onClick={() => beginCreation("organization")}>Create organization</button>}
          </section>}
      </main>
      {organization && <PresenceSidebar organizationId={organization.id} open={presenceOpen} onClose={() => setPresenceOpen(false)} onAuthLost={authLost}
        userId={user.id} onMessage={openDirect} conversations={directConversations} selectedConversation={direct} members={members}
        canStartDirect={canCreate} />}
    </div>
    {information && <Dialog title={information === "user" ? "User information" : "Organization information"} onClose={() => setInformation(null)}>
      {information === "user" ? <><dl><dt>Name</dt><dd>{user.name}</dd><dt>Email</dt><dd>{user.email}</dd></dl>
        <EmailVerification onVerified={() => { void request<Account>("/auth/me").then(onAccount).catch(cause => setError(errorMessage(cause))); }} />
        <AccountSecurity onAuthLost={authLost} onChanged={message => onSignedOut(message)} /></>
        : organization && <dl><dt>Name</dt><dd>{organization.name}</dd><dt>Your role</dt><dd>{organization.role}</dd></dl>}
    </Dialog>}
    {tool && organization && <Dialog title={tool === "bots" ? "My bots" : tool === "knowledge" ? "Shared knowledge" : tool === "prices" ? "Model capabilities" : "Usage and energy"} onClose={() => setTool(null)}>
      {tool === "bots" && pairCode && <label>Approve in organization<select value={organization.id} onChange={(event) => switchOrganization(event.target.value)}>
        {organizations.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>}
      <LazyView label={tool === "bots" ? "My bots" : tool === "knowledge" ? "Shared knowledge" : tool === "prices" ? "Model capabilities" : "Usage and energy"}>
      {tool === "bots" ? <BotAdministration key={organization.id} organizationId={organization.id} personal readOnly={organization.role === "viewer"} pairCode={pairCode} onConnected={() => {
        setPairCode(undefined); setTool(null); const url = new URL(window.location.href); url.searchParams.delete("bot_connect"); window.history.replaceState(null, "", url);
      }} />
        : tool === "knowledge" ? <KnowledgeBrowser key={organization.id} organizationId={organization.id} hierarchy={hierarchy}
          canWrite={organization.role !== "viewer"} onAuthLost={authLost} />
        : tool === "prices" ? <OrganizationModelBrowser key={organization.id} organizationId={organization.id} canManage={["owner", "admin"].includes(organization.role)} onAuthLost={authLost} />
          : <OrganizationUsagePanel key={organization.id} organizationId={organization.id} canManage={["owner", "admin"].includes(organization.role)} onAuthLost={authLost} />}
      </LazyView>
    </Dialog>}
    {shortcutsOpen && <ShortcutsHelp onClose={() => setShortcutsOpen(false)} />}
    {creation === "organization" && <OrganizationCreationDialog organizations={organizations}
      onClose={() => { setCreation(null); setCreationParent(undefined); }} onCreate={async (body) => {
        const item = await request<Organization>("/organizations", { method: "POST", body });
        setOrganizations((existing) => [...existing, item]); switchOrganization(item.id);
      }} />}
    {creation && creation !== "organization" && organization && <CreationDialog kind={creation} hierarchy={hierarchy} organizationId={organization.id} parentId={creationParent}
      members={members} userId={user.id} canCreatePrivate={["owner", "admin"].includes(organization.role)} onClose={() => { setCreation(null); setCreationParent(undefined); }} onCreate={async (body) => {
      if (organization) {
        const entity = await request<{ id: string }>(organizationPath(organization.id) + "/" + creation + "s", { method: "POST", body });
        if (creation === "topic") setSelection({ topic: entity.id, anchor: null });
        preferenceRefresh();
      }
    }} />}
    {entitySettings?.kind === "project" && organization && hierarchy.projects.find((item) => item.id === entitySettings.id) && <ProjectSettingsDialog
      organizationId={organization.id} project={hierarchy.projects.find((item) => item.id === entitySettings.id)!} members={members}
      canDelete={["owner", "admin"].includes(organization.role)}
      onClose={() => setEntitySettings(null)} onChanged={preferenceRefresh} />}
    {entitySettings?.kind === "channel" && organization && hierarchy.channels.find((item) => item.id === entitySettings.id) && <ChannelSettingsDialog
      organizationId={organization.id} channel={hierarchy.channels.find((item) => item.id === entitySettings.id)!}
      onClose={() => setEntitySettings(null)} onChanged={preferenceRefresh} />}
    {entitySettings?.kind === "topic" && organization && hierarchy.topics.some((item) => item.id === entitySettings.id) && <Dialog title="Topic settings" onClose={() => setEntitySettings(null)}>
      <TopicRenameControl key={entitySettings.id} organizationId={organization.id} topic={hierarchy.topics.find(item => item.id === entitySettings.id)!} onChanged={preferenceRefresh} />
      <DeletionControl organizationId={organization.id} kind="topic" entityId={entitySettings.id} onDeleted={() => { preferenceRefresh(); setEntitySettings(null); }} />
    </Dialog>}
    {admin && organization && <Administration key={organization.id} organization={organization} onClose={() => setAdmin(false)} onRefresh={preferenceRefresh} onAuthLost={authLost} />}
  </div></MentionSelf.Provider></ReferenceContext.Provider>;
}
