"""Keep the bridge's secret in this Windows user's Credential Manager.

Written after LectureWeave+'s credential_store.py. The secret used to sit in
config.json in plain text; now config.json holds no secret on Windows. Off Windows
(the checks, a developer's machine) or when the store refuses, it stays in the file.

    read()        -> the stored secret, or ""
    write(secret) -> True if the store kept it
    delete()      -> True if there was one

3.1.0: the campaigns' backup keys are kept the same way, under their own name (`target=KEYS`).
"""
from __future__ import annotations

import ctypes
import os

TARGET = "CodexBridge/Secret"
KEYS = "CodexBridge/BackupKeys"
MOST = 2560  # bytes: Windows' own limit for one entry
CRED_TYPE_GENERIC = 1
CRED_PERSIST_LOCAL_MACHINE = 2  # this user, on this PC (despite the name)
ERROR_NOT_FOUND = 1168


def available() -> bool:
    """False off Windows, and when CODEX_BRIDGE_NO_CREDSTORE is set (the checks)."""
    return os.name == "nt" and not os.environ.get("CODEX_BRIDGE_NO_CREDSTORE")


def _api():
    from ctypes import wintypes

    class FILETIME(ctypes.Structure):
        _fields_ = [("dwLowDateTime", wintypes.DWORD), ("dwHighDateTime", wintypes.DWORD)]

    class CREDENTIALW(ctypes.Structure):
        _fields_ = [
            ("Flags", wintypes.DWORD), ("Type", wintypes.DWORD), ("TargetName", wintypes.LPWSTR),
            ("Comment", wintypes.LPWSTR), ("LastWritten", FILETIME),
            ("CredentialBlobSize", wintypes.DWORD), ("CredentialBlob", ctypes.POINTER(ctypes.c_ubyte)),
            ("Persist", wintypes.DWORD), ("AttributeCount", wintypes.DWORD),
            ("Attributes", ctypes.c_void_p), ("TargetAlias", wintypes.LPWSTR), ("UserName", wintypes.LPWSTR),
        ]

    lib = ctypes.WinDLL("advapi32", use_last_error=True)  # type: ignore[attr-defined]
    lib.CredWriteW.argtypes = [ctypes.POINTER(CREDENTIALW), wintypes.DWORD]
    lib.CredWriteW.restype = wintypes.BOOL
    lib.CredReadW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.POINTER(ctypes.POINTER(CREDENTIALW))]
    lib.CredReadW.restype = wintypes.BOOL
    lib.CredDeleteW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD]
    lib.CredDeleteW.restype = wintypes.BOOL
    lib.CredFree.argtypes = [ctypes.c_void_p]
    lib.CredFree.restype = None
    return lib, CREDENTIALW


def read(target: str = TARGET) -> str:
    if not available():
        return ""
    try:
        lib, CRED = _api()
        ptr = ctypes.POINTER(CRED)()
        if lib.CredReadW(target, CRED_TYPE_GENERIC, 0, ctypes.byref(ptr)):
            try:
                c = ptr.contents
                return ctypes.string_at(c.CredentialBlob, c.CredentialBlobSize).decode("utf-16-le").strip()
            finally:
                lib.CredFree(ptr)
    except OSError:
        pass
    return ""


def write(secret: str, target: str = TARGET) -> bool:
    if not available() or not secret:
        return False
    try:
        lib, CRED = _api()
        blob = secret.encode("utf-16-le")
        if len(blob) > MOST:
            return False
        buf = (ctypes.c_ubyte * len(blob)).from_buffer_copy(blob)
        c = CRED()
        c.Type = CRED_TYPE_GENERIC
        c.TargetName = target
        c.Comment = "Codex+ bridge: " + ("the secret Codex+ sends with each question" if target == TARGET else "the keys it reads backups with")
        c.CredentialBlobSize = len(blob)
        c.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte))
        c.Persist = CRED_PERSIST_LOCAL_MACHINE
        c.UserName = "Codex Bridge"
        return bool(lib.CredWriteW(ctypes.byref(c), 0)) and read(target) == secret
    except OSError:
        return False


def delete(target: str = TARGET) -> bool:
    if not available():
        return False
    try:
        lib, _ = _api()
        return bool(lib.CredDeleteW(target, CRED_TYPE_GENERIC, 0))
    except OSError:
        return False
