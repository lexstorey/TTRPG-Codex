/* 71-relationship-history.js — v42.46

   Relationship history is removed. It appended a "Relationship history" block
   to the Connections hub and recorded an event every time a relationship
   changed; neither is wanted.

   This file stays as a no-op because two callers use CodexHistory without a
   guard — `72-codex-final-pass.js` (undo bookkeeping) and `75-relationship-edit.js`
   (the relationship editor) — so deleting it outright would throw mid-save.
   With these stubs nothing is recorded and nothing is rendered.

   Events already stored on records (`codexRelationshipHistory`) are left alone
   rather than deleted behind your back. They are inert: nothing reads them now.
   Say the word and a one-time pass can strip them from the campaign. */
const CodexHistory = {
  captureCollection() { /* no longer recorded */ },
  recordChange() { /* no longer recorded */ },
  events() { return []; },
  render() { return ''; }
};
window.CodexHistory = CodexHistory;
