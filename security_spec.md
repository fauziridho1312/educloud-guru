# Security Specification — EduCloud Guru Firestore Rules

## 1. Data Invariants
1. Profil guru (`/users/{uid}/profile/{docId}`) hanya dapat dibaca dan ditulis oleh pemilik terautentikasi (`request.auth.uid == uid`) dengan email terverifikasi (`request.auth.token.email_verified == true`), karena berisi PII (email, NIP/NUPTK).
2. Seluruh rekaman workspace guru (`/users/{uid}/records/{recordId}`) hanya dapat dibaca, ditulis, dan dihapus oleh pemilik yang `uid`-nya cocok dengan path `uid` DAN `data.ownerUid == request.auth.uid`.
3. Item publik (`/publicShared/{shareCode}`) dapat dibaca oleh siapa saja (siswa melalui tautan berbagi) namun hanya dapat dibuat, diperbarui, atau dihapus oleh pemilik asli (`ownerUid == request.auth.uid`, dan pada update `incoming().ownerUid == existing().ownerUid`).
4. Seluruh operasi tulis wajib lolos fungsi validasi ketat (`isValidProfile`, `isValidWorkspaceRecord`, `isValidPublicSharedItem`) dengan batasan panjang string, pola ID (`^[a-zA-Z0-9_\\-]+$`), dan pengecekan `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Attack Vectors & Expected Denials
1. Unauthenticated read on `/users/u1/profile/main` -> PERMISSION_DENIED.
2. Cross-user read on `/users/u2/records/r1` as `u1` -> PERMISSION_DENIED.
3. Unverified email write on `/users/u1/profile/main` (`email_verified: false`) -> PERMISSION_DENIED.
4. Identity spoofing (`ownerUid: "u2"`) on `/users/u1/records/r1` -> PERMISSION_DENIED.
5. Ghost/shadow field injection (`isAdmin: true`) on create -> PERMISSION_DENIED (`hasOnly` check).
6. Ghost/shadow field injection on update -> PERMISSION_DENIED (`affectedKeys().hasOnly(...)`).
7. Oversized path ID (> 128 chars or invalid chars) -> PERMISSION_DENIED (`isValidId`).
8. Oversized string field (`fullName` > 200 chars) -> PERMISSION_DENIED.
9. Invalid `entityType` enum on `/users/u1/records/r1` -> PERMISSION_DENIED.
10. Overwriting another teacher's `/publicShared/{shareCode}` (`ownerUid != request.auth.uid`) -> PERMISSION_DENIED.
11. Mutating immutable `ownerUid` or `uid` on update -> PERMISSION_DENIED.
12. Querying `/users/{uid}/records` as a non-owner -> PERMISSION_DENIED (`allow list` checks `resource.data.ownerUid == request.auth.uid`).
