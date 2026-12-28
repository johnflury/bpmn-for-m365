declare interface IBpmnCommonStrings {
  NoFileSelected: string;
  Loading: string;
  ErrorTitle: string;
  LoadFileError: string;
  InvalidBpmnError: string;
  InvalidDmnError: string;
  SaveButton: string;
  Saving: string;
  Saved: string;
  UnsavedChanges: string;
  SaveError: string;
  ConflictError: string;
  ReloadButton: string;
  SaveCopyButton: string;
  SavedCopy: string;
  CloseButton: string;
  ZoomInButton: string;
  ZoomOutButton: string;
  ZoomFitButton: string;
  EditButton: string;
  DiscardTitle: string;
  DiscardMessage: string;
  DiscardButton: string;
  LiveValidation: string;
  BackButton: string;
  OpenCalledProcess: string;
  KeepEditingButton: string;
  CommentsButton: string;
  CommentsTitle: string;
  CommentsAll: string;
  CommentsHint: string;
  NoComments: string;
  AddCommentPlaceholder: string;
  AddCommentButton: string;
  DeleteCommentButton: string;
  ShowAllCommentsButton: string;
  RemovedElement: string;
  CommentBadgeTitle: string;
  CommentsError: string;
}

declare module 'BpmnCommonStrings' {
  const strings: IBpmnCommonStrings;
  export = strings;
}
