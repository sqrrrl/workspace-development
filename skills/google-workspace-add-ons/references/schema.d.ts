// ============================================================================
// Google Workspace add-ons — WIRE (JSON) schema, as TypeScript types.
//
// GENERATED — do not edit by hand. Regenerate with tools/gen-addons-schema.mjs.
// Provenance: derived from verified add-on wire schemas (framework-neutral output).
// Why bundled: the RPC reference documents card widgets (google.apps.card.v1) but is silent or
// stale on most RESPONSE / EVENT / WORKFLOW shapes below. These are the shapes to trust for
// exact field names — do not invent fields. If the RPC reference later documents a shape, it
// wins; re-verify then.
//
// SCOPE OF TRUST: the RESPONSE / EVENT / WORKFLOW / Chat shapes are the reason this file exists —
// trust them here. For the CARD widget types (Card, Section, Button, TextInput, SelectionInput,
// DecoratedText, …), google.apps.card.v1 is authoritative and more complete — defer to it and
// expect this file to lag slightly on widget fields/enums.
// Generated: 2026-07-23
// ============================================================================

export interface Action {
  function: string;
  parameters?: ActionParameter[];
  loadIndicator?: "SPINNER" | "NONE";
  persistValues?: boolean;
}

export interface ActionInvocation {
  inputs?: Record<string, VariableData>;
}

export interface ActionParameter {
  key: string;
  value: string;
}

export interface AddedToSpacePayload {
  space: Space;
  interactionAdd?: boolean;
  configCompleteRedirectUri: string;
}

export interface AddonAttachment {
  resourceUrl?: string;
  title?: string;
  mimeType?: string;
  iconUrl?: string;
}

export interface AppCommandMetadata {
  appCommandId: number;
  appCommandType: "SLASH_COMMAND" | "QUICK_COMMAND";
}

export interface AppCommandPayload {
  appCommandMetadata: AppCommandMetadata;
  space: Space;
  thread: Thread;
  message: Message;
  isDialogEvent?: boolean;
  dialogEventType?: "REQUEST_DIALOG" | "SUBMIT_DIALOG";
}

export interface Attendee {
  email?: string;
  displayName?: string;
  organizer?: boolean;
  self?: boolean;
  resource?: boolean;
  responseStatus?: "ACCEPTED" | "DECLINED" | "NEEDS_ACTION" | "TENTATIVE";
  comment?: string;
}

export interface AuthorizationError {
  basicAuthorizationPrompt?: {
  authorizationUrl: string;
  resource: string;
};
  customAuthorizationPrompt?: RenderActions;
  requestingGoogleScopes?: {
  scopes: string[];
};
}

export interface AuthorizationEventObject {
  userOAuthToken?: string;
  userIdToken?: string;
  systemIdToken?: string;
  authorizedScopes?: string[];
}

export interface BackgroundAsset {
  color?: Color;
  designToken?: DesignToken;
  borderStyle?: BorderStyle;
}

export interface BorderStyle {
  type: "NO_BORDER" | "STROKE";
  strokeColor?: Color;
  cornerRadius?: number;
  shapeStyle?: ShapeStyle;
}

export interface Button {
  text?: string;
  altText?: string;
  icon?: Icon;
  color?: Color;
  onClick?: OnClick;
  disabled?: boolean;
  type?: "OUTLINED" | "FILLED";
  width?: Dimension;
}

export interface ButtonClickedPayload {
  space: Space;
  message: Message;
  isDialogEvent?: boolean;
  dialogEventType?: "REQUEST_DIALOG" | "SUBMIT_DIALOG";
}

export interface ButtonList {
  buttons: Button[];
}

export interface CalendarAction {
  editAttendeesActionMarkup?: {
  addAttendeeEmails: string[];
};
  editConferenceDataActionMarkup?: {
  conferenceData: ConferenceDataMarkup;
};
  addAttachmentsActionMarkup?: {
  addonAttachments: AddonAttachment[];
};
}

export interface CalendarCapabilities {
  canSeeAttendees?: boolean;
  canAddAttendees?: boolean;
  canSeeConferenceData?: boolean;
  canSetConferenceData?: boolean;
  canAddAttachments?: boolean;
}

export interface CalendarEventObject {
  calendarId?: string;
  id?: string;
  attendees?: Attendee[];
  capabilities?: CalendarCapabilities;
  conferenceData?: ConferenceDataMarkup;
  organizer?: Organizer;
  recurringEventId?: string;
}

export interface Card {
  name?: string;
  header?: CardHeader;
  sections: Section[];
  cardActions?: CardAction[];
  fixedFooter?: CardFixedFooter;
  sectionDividerStyle?: "NO_DIVIDER" | "SOLID_DIVIDER";
  displayStyle?: "PEEK" | "REPLACE";
  peekCardHeader?: CardHeader;
}

export interface CardAction {
  actionLabel: string;
  onClick: OnClick;
}

export interface CardFixedFooter {
  primaryButton?: Button;
  secondaryButton?: Button;
  widgets?: NestedWidget[];
}

export interface CardHeader {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  imageType?: "SQUARE" | "CIRCLE";
  imageAltText?: string;
}

export interface CardWithId {
  cardId?: string;
  card: Card;
}

export interface Carousel {
  carouselCards: {
  widgets?: Widget[];
  footerWidgets?: Widget[];
}[];
}

export interface ChatDataActionMarkup {
  createMessageAction?: CreateMessageAction;
  updateMessageAction?: UpdateMessageAction;
  updateInlinePreviewAction?: UpdateInlinePreviewAction;
}

export interface ChatDataSource {
  spaceDataSource?: SpaceDataSource;
}

export interface ChatEventObject {
  messagePayload?: MessagePayload;
  addedToSpacePayload?: AddedToSpacePayload;
  removedFromSpacePayload?: RemovedFromSpacePayload;
  buttonClickedPayload?: ButtonClickedPayload;
  widgetUpdatedPayload?: WidgetUpdatedPayload;
  appCommandPayload?: AppCommandPayload;
  user: User;
  space?: Space;
  eventTime: string;
}

export interface Chip {
  icon?: Icon;
  label?: string;
  onClick?: OnClick;
  disabled?: boolean;
  altText?: string;
  backgroundAsset?: BackgroundAsset;
}

export interface ChipList {
  chips: Chip[];
  layout?: "WRAPPED" | "HORIZONTAL_SCROLLABLE";
}

export interface CollapseControl {
  horizontalAlignment?: "START" | "CENTER" | "END";
  expandButton?: Button;
  collapseButton?: Button;
}

export interface Color {
  red?: number;
  green?: number;
  blue?: number;
  alpha?: number;
}

export interface Column {
  horizontalSizeStyle?: "FILL_MINIMUM_SPACE" | "FILL_AVAILABLE_SPACE";
  horizontalAlignment?: "START" | "CENTER" | "END";
  verticalAlignment?: "TOP" | "CENTER" | "BOTTOM";
  widgets: Widget[];
}

export interface Columns {
  columnItems: Column[];
}

export interface CommonEventObject {
  hostApp: string;
  platform?: string;
  userLocale?: string;
  timeZone?: TimeZone;
  formInputs?: Record<string, {
  stringInputs?: {
  value: string[];
};
  dateInput?: {
  msSinceEpoch: number;
};
  dateTimeInput?: {
  msSinceEpoch: number;
  hasDate: boolean;
  hasTime: boolean;
};
  timeInput?: {
  hours: number;
  minutes: number;
};
}>;
  parameters?: Record<string, string>;
  invokedFunction?: string;
}

export interface ConferenceDataMarkup {
  conferenceId?: string;
  entryPoints?: EntryPointMarkup[];
  error?: "AUTHENTICATION" | "TEMPORARY" | "PERMANENT" | "PERMISSION_DENIED" | "CONFERENCE_SOLUTION_FORBIDDEN";
  conferenceSolutionId?: string;
  note?: string;
}

export interface CreateMessageAction {
  message: {
  body?: unknown;
  cards?: unknown;
  cardsV2?: {
  cardId?: string;
  card: Card;
}[];
};
}

export interface DataSourceConfig {
  remoteDataSource?: Action;
  platformDataSource?: PlatformDataSource;
}

export interface DateTimePicker {
  name: string;
  label?: string;
  type: "DATE_AND_TIME" | "DATE_ONLY" | "TIME_ONLY";
  valueMsEpoch?: number;
  timezoneOffsetDate?: number;
  onChangeAction?: Action;
  disabled?: boolean;
  hostAppDataSource?: HostAppDataSource;
}

export interface DecoratedText {
  text: string;
  topLabel?: string;
  bottomLabel?: string;
  startIcon?: Icon;
  endIcon?: Icon;
  button?: Button;
  switchControl?: {
  name: string;
  value: string;
  selected?: boolean;
  onChangeAction?: Action;
  controlType?: "SWITCH" | "CHECKBOX" | "CHECK_BOX";
};
  onClick?: OnClick;
  topLabelText?: TextParagraph;
  bottomLabelText?: TextParagraph;
  contentText?: TextParagraph;
  startIconVerticalAlignment?: "TOP" | "MIDDLE" | "BOTTOM";
  startIconBackgroundAsset?: BackgroundAsset;
  controlVerticalAlignment?: "TOP" | "MIDDLE" | "BOTTOM";
  wrapText?: boolean;
}

export interface DesignToken {
  tokenName: string;
  tokenValueType: "COLOR" | "TYPOGRAPHY";
}

export interface Dimension {
  type: "TYPE_FILL_CONTAINER" | "TYPE_FIT_CONTENT";
}

export interface Divider {}

export interface DocsEventObject {
  id?: string;
  title?: string;
  addonHasFileScopePermission?: boolean;
  matchedUrl?: {
  url: string;
};
}

export interface DriveAction {
  requestFileScope?: {
  itemId: string;
};
}

export interface DriveEventObject {
  selectedItems?: DriveItem[];
  activeCursorItem?: DriveItem;
}

export interface DriveItem {
  id: string;
  mimeType?: string;
  title?: string;
  iconUrl?: string;
  addonHasFileScopePermission?: boolean;
}

export interface EditorAction {
  requestFileScopeForActiveDocument?: {};
}

export interface EditorEventObject {
  id?: string;
  title?: string;
  addonHasFileScopePermission?: boolean;
  matchedUrl?: {
  url: string;
};
}

export interface ElementConfiguration {
  inputs?: Record<string, VariableData>;
}

export interface ElementUiAutocomplete {
  inputs?: Record<string, VariableData>;
  invokedFunction: string;
  query?: string;
}

export interface EntryPointMarkup {
  type?: "VIDEO" | "PHONE" | "SIP" | "MORE";
  uri?: string;
  label?: string;
  meetingCode?: string;
  accessCode?: string;
  passcode?: string;
  password?: string;
  pin?: string;
  regionCode?: string;
  features?: ("TOLL" | "TOLL_FREE")[];
}

export interface FormattedText {
  formattedTextElements: FormattedTextElement[];
}

export interface FormattedTextElement {
  styledText?: StyledText;
  hyperlink?: Hyperlink;
  chip?: Chip;
}

export interface GetAutocompleteResponse {
  autoComplete: Suggestions;
}

export interface GmailAction {
  updateDraftActionMarkup?: UpdateDraftActionMarkup;
  openCreatedDraftActionMarkup?: OpenCreatedDraftActionMarkup;
}

export interface GmailEventObject {
  messageId?: string;
  threadId?: string;
  accessToken?: string;
  toRecipients?: string[];
  ccRecipients?: string[];
  bccRecipients?: string[];
  subject?: string;
}

export interface Grid {
  title?: string;
  items: GridItem[];
  borderStyle?: {
  type?: "NO_BORDER" | "STROKE";
  strokeColor?: Color;
  cornerRadius?: number;
};
  columnCount?: number;
  onClick?: OnClick;
}

export interface GridItem {
  id?: string;
  image?: {
  imageUri: string;
  cropStyle?: ImageCropStyle;
  borderStyle?: BorderStyle;
};
  title?: string;
  subtitle?: string;
  layout?: "TEXT_BELOW" | "TEXT_ABOVE";
}

export interface HostAppActionMarkup {
  gmailAction?: GmailAction;
  calendarAction?: CalendarAction;
  driveAction?: DriveAction;
  editorAction?: EditorAction;
  workflowAction?: WorkflowAction;
}

export interface HostAppDataActionMarkup {
  chatDataAction?: ChatDataActionMarkup;
}

export interface HostAppDataSource {
  chatDataSource?: ChatDataSource;
  workflowDataSource?: WorkflowDataSource;
}

export interface Hyperlink {
  text: string;
  link: string;
}

export interface Icon {
  knownIcon?: string;
  iconUrl?: string;
  altText?: string;
  imageType?: "SQUARE" | "CIRCLE";
  materialIcon?: {
  name: string;
  fill?: boolean;
  weight?: number;
  grade?: number;
  color?: Color;
};
}

export interface Image {
  imageUrl: string;
  onClick?: OnClick;
  altText?: string;
  width?: Dimension;
}

export interface ImageCropStyle {
  type?: "SQUARE" | "CIRCLE" | "RECTANGLE_CUSTOM" | "RECTANGLE_4_3" | "RECTANGLE_16_9";
  aspectRatio?: number;
}

export interface InsertContent {
  content: string;
  contentType?: "TEXT" | "MUTABLE_HTML" | "IMMUTABLE_HTML";
}

export interface InsertSection {
  section: Section;
  belowSectionId?: string;
  onCardTop?: boolean;
}

export interface InsertWidget {
  widget: Widget;
  belowWidgetId?: string;
  aboveWidgetId?: string;
}

export interface LinkPreview {
  title?: string;
  previewCard?: Card;
}

export interface Message {
  name: string;
  thread?: Thread;
}

export interface MessagePayload {
  space: Space;
  message: Message;
  configCompleteRedirectUri: string;
}

export interface ModifyCard {
  insertSection?: InsertSection;
  removeSection?: RemoveSection;
  replaceSection?: Section;
  insertWidget?: InsertWidget;
  removeWidget?: RemoveWidget;
  replaceWidget?: Widget;
  updateWidget?: UpdateWidget;
}

export interface Navigation {
  pushCard?: Card;
  pop?: boolean;
  popToRoot?: boolean;
  popToCard?: string;
  updateCard?: Card;
  endNavigation?: {
  action?: "CLOSE_DIALOG" | "CLOSE_DIALOG_AND_EXECUTE";
};
}

export interface NestedWidget {
  textParagraph?: TextParagraph;
  image?: Image;
  buttonList?: ButtonList;
}

export interface Notification {
  text: string;
}

export interface OnClick {
  action?: Action;
  openLink?: OpenLink;
  openDynamicLinkAction?: Action;
  card?: Card;
  overflowMenu?: OverflowMenu;
}

export interface OpenCreatedDraftActionMarkup {
  draftId?: string;
  draftThreadId?: string;
}

export interface OpenLink {
  url: string;
  openAs?: "FULL_SIZE" | "OVERLAY";
  onClose?: "NOTHING" | "RELOAD";
}

export interface Organizer {
  email: string;
}

export interface OverflowMenu {
  items: OverflowMenuItem[];
}

export interface OverflowMenuItem {
  text: string;
  startIcon?: Icon;
  onClick?: OnClick;
  disabled?: boolean;
}

export interface PlatformDataSource {
  hostAppDataSource: HostAppDataSource;
}

export interface Recipient {
  email?: string;
}

export interface RemovedFromSpacePayload {
  space: Space;
}

export interface RemoveSection {
  sectionId: string;
}

export interface RemoveWidget {
  widgetId: string;
}

export interface RenderActions {
  action?: {
  navigations?: Navigation[];
  link?: OpenLink;
  links?: {
  title: string;
  url: string;
}[];
  linkOpen?: OpenLink;
  notification?: Notification;
  linkPreview?: LinkPreview;
  modifyCard?: ModifyCard;
};
  hostAppAction?: HostAppActionMarkup;
}

export interface RootEventObject {
  commonEventObject: CommonEventObject;
  authorizationEventObject?: AuthorizationEventObject;
  workflow?: WorkflowEventObject;
  gmail?: GmailEventObject;
  calendar?: CalendarEventObject;
  drive?: DriveEventObject;
  docs?: DocsEventObject;
  sheets?: SheetsEventObject;
  slides?: SlidesEventObject;
  chat?: ChatEventObject;
}

export interface Section {
  id?: string;
  header?: string;
  widgets: Widget[];
  collapsible?: boolean;
  uncollapsibleWidgetsCount?: number;
  headerStartIcon?: Icon;
  collapseControl?: CollapseControl;
  backgroundAsset?: BackgroundAsset;
}

export interface SelectionInput {
  name: string;
  label?: string;
  type: "CHECK_BOX" | "RADIO_BUTTON" | "SWITCH" | "DROPDOWN" | "MULTI_SELECT";
  selectionItemGroups?: SelectionItemGroup[];
  items?: SelectionItem[];
  onChangeAction?: Action;
  multiSelectMaxSelectedItems?: number;
  multiSelectMinQueryLength?: number;
  maxResults?: number;
  minChactersTrigger?: number;
  disabled?: boolean;
  externalDataSource?: Action;
  platformDataSource?: PlatformDataSource;
  dataSourceConfigs?: DataSourceConfig[];
}

export interface SelectionItem {
  text: string;
  value: string;
  selected?: boolean;
  startIconUri?: string;
  bottomText?: string;
}

export interface SelectionItemGroup {
  items: SelectionItem[];
}

export interface ShapeStyle {
  topStart?: string;
  topEnd?: string;
  bottomStart?: string;
  bottomEnd?: string;
}

export interface SheetsEventObject {
  id?: string;
  title?: string;
  addonHasFileScopePermission?: boolean;
  matchedUrl?: {
  url: string;
};
}

export interface SlidesEventObject {
  id?: string;
  title?: string;
  addonHasFileScopePermission?: boolean;
  matchedUrl?: {
  url: string;
};
}

export interface Space {
  name: string;
}

export interface SpaceDataSource {
  defaultToCurrentSpace: boolean;
}

export interface StyledText {
  text: string;
  fontWeight?: "LIGHT" | "MEDIUM" | "BOLD";
  styles?: ("ITALIC" | "UNDERLINE" | "STRIKETHROUGH" | "UPPERCASE" | "LOWERCASE" | "CODE" | "CODE_BLOCK")[];
  color?: Color;
  designToken?: DesignToken;
}

export interface SubmitFormResponse {
  renderActions: RenderActions;
  stateChanged?: boolean;
}

export interface SuggestionItem {
  text: string;
}

export interface Suggestions {
  items: SuggestionItem[];
}

export interface TextInput {
  name: string;
  label?: string;
  hintText?: string;
  value?: string;
  type?: "SINGLE_LINE" | "MULTIPLE_LINE";
  onChangeAction?: Action;
  initialSuggestions?: Suggestions;
  autoCompleteAction?: Action;
  placeholderText?: string;
  disabled?: boolean;
  hostAppDataSource?: HostAppDataSource;
  validation?: Validation;
}

export interface TextParagraph {
  text: string;
  formattedText?: FormattedText;
  maxLines?: number;
  textSyntax?: "MARKDOWN" | "HTML";
}

export interface Thread {
  name: string;
}

export interface TimeZone {
  id: string;
  offset?: number;
}

export interface UpdateBody {
  insertContents?: InsertContent[];
  type?: "INSERT_AT_END" | "INSERT_AT_START" | "IN_PLACE_INSERT" | "REPLACE";
}

export interface UpdateDraftActionMarkup {
  updateToRecipients?: {
  toRecipients: Recipient[];
};
  updateCcRecipients?: {
  ccRecipients: Recipient[];
};
  updateBccRecipients?: {
  bccRecipients: Recipient[];
};
  updateSubject?: {
  subject: string;
};
  updateBody?: UpdateBody;
}

export interface UpdateInlinePreviewAction {
  cardsV2: CardWithId[];
}

export interface UpdateMessageAction {
  message: {
  body?: unknown;
  cards?: unknown;
  cardsV2?: CardWithId[];
};
  updateMask?: string;
}

export interface UpdateWidget {
  selectionInputWidgetSuggestions?: {
  suggestions: SelectionItem[];
};
}

export interface User {
  name: string;
  displayName?: string;
  domainId?: string;
  type: "BOT" | "HUMAN";
  isAnonymous?: boolean;
}

export interface Validation {
  characterLimit?: number;
  inputType?: string;
}

export interface VariableData {
  booleanValues?: boolean[];
  integerValues?: number[];
  floatValues?: number[];
  stringValues?: string[];
  timestampValues?: string[];
  resourceReferences?: string[];
  resourceDataValues?: {
  resourceId?: string;
  fields: Record<string, VariableData>;
}[];
  emailAddressValues?: string[];
  textFormatValues?: unknown[];
}

export interface Widget {
  textParagraph?: TextParagraph;
  image?: Image;
  decoratedText?: DecoratedText;
  buttonList?: ButtonList;
  textInput?: TextInput;
  selectionInput?: SelectionInput;
  dateTimePicker?: DateTimePicker;
  divider?: Divider;
  grid?: Grid;
  columns?: Columns;
  carousel?: Carousel;
  chipList?: ChipList;
}

export interface WidgetUpdatedPayload {
  space: Space;
}

export interface WorkflowAction {
  returnOutputVariablesAction?: {
  variables?: Record<string, VariableData>;
  log?: WorkflowTextFormatMarkup;
};
  resourceRetrievedAction?: {
  resourceData?: {
  fields?: Record<string, VariableData>;
};
};
  returnElementErrorAction?: {
  developerErrorMessage?: string;
  errorLog?: WorkflowTextFormatMarkup;
  errorActionability?: "ACTIONABLE" | "NOT_ACTIONABLE";
  retryability?: "RETRYABLE" | "NOT_RETRYABLE";
};
  saveWorkflowAction?: {};
  workflowValidationErrorAction?: {
  severity?: "CRITICAL" | "WARNING" | "INFO";
};
}

export interface WorkflowChip {
  icon?: string;
  label?: string;
  url?: string;
}

export interface WorkflowDataSource {
  includeVariable: boolean;
  type: string;
}

export interface WorkflowEventObject {
  actionInvocation?: ActionInvocation;
  elementConfiguration?: ElementConfiguration;
  resourceRetrieval?: {
  resourceReference: {
  resourceId: string;
  resourceType: string;
};
};
  resourceFieldsDefinitionRetrieval?: {
  elementId: string;
  inputs?: Record<string, VariableData>;
};
  elementUiAutocomplete?: ElementUiAutocomplete;
}

export interface WorkflowHyperlink {
  text: string;
  link: string;
}

export interface WorkflowListContainer {
  listType: "ORDERED" | "UNORDERED";
  listNestLevel?: number;
  listItems: WorkflowListItem[];
}

export interface WorkflowListItem {
  textFormatElements: WorkflowTextFormatElement[];
}

export interface WorkflowStyledText {
  text: string;
  fontWeight?: "LIGHT" | "MEDIUM" | "BOLD";
  color?: Color;
  styles?: ("ITALIC" | "UNDERLINE" | "STRIKETHROUGH" | "UPPERCASE" | "CODE" | "CODE_BLOCK")[];
}

export type WorkflowTextFormatElement = {
  text: string;
} | {
  chip: WorkflowChip;
} | {
  styledText: WorkflowStyledText;
} | {
  hyperlink: WorkflowHyperlink;
} | {
  listContainer: WorkflowListContainer;
};

export interface WorkflowTextFormatMarkup {
  textFormatElements: WorkflowTextFormatElement[];
}
