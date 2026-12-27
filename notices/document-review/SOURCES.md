# Review queue

Adapted the revision filter and ordering from nkwib/paseo-doc-viewer, shared/turn-docs.ts, changedDuringTurn, commit ef535f7ec6d5ec4921eb85706462223cf5ffb36e (MIT, see Doc-Viewer-MIT.txt). The filter in shared/review.ts works on explicitly tracked workspace files, with the last local revision as baseline. No timestamp window, workspace-wide scan or additional viewer is included.
