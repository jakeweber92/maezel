export type JoinStep =
  | 'loading'
  | 'load-failed'
  | 'signed-out'
  | 'join'
  | 'already-in-this-household'
  | 'in-other-household'
  | 'invite-unusable';
