# Security Specification — TPQ Digital (`adm-tpq`)

## 1. Data Invariants
1. **Default Deny**: Every collection not explicitly matched is denied for all reads and writes.
2. **RBAC Isolation**: Only authenticated `asatidz` users (verified via `/users/{uid}.role == 'asatidz'` or bootstrapped verified admin `nurulislam.cangkiran@gmail.com`) can manage institutional master data (`tpqProfile`, `asatidz`, `santri`, `absensiAsatidz`, `bankAccounts`, `keuangan`, `dokumentasi`, `hafalanItems`) or approve/cancel `syahriahPayments` and `transferProofs`.
3. **Privilege Escalation Prevention**: Users cannot assign themselves `role: 'asatidz'` if their email ends in `@tpq.com`, and no non-asatidz user may modify their `role` or `uid` field in `/users/{uid}`.
4. **PII Protection**: Sensitive fields (`nik`, `alamat`, `tempatLahir`, `tanggalLahir`) in `asatidz` and `santri` are never exposed to other santri; public payment transparency uses the PII-free `santriStatus` collection (`santriId`, `nama`, `paidMonths`).
5. **Query Security**: Every `allow list` rule enforces ownership (`resource.data.santriLoginEmail == request.auth.token.email`) or `isAsatidz()`, never relying on client-side filtering alone.
6. **Payload & Temporal Integrity**: All document IDs are validated against `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), all string fields enforce explicit `size()` limits, and `createdAt`/`updatedAt` timestamps must match `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/santri/{id}` -> `PERMISSION_DENIED`
2. Unauthenticated write on `/tpqProfile/main` -> `PERMISSION_DENIED`
3. Santri (`@tpq.com`) attempting to create `/users/{uid}` with `role: 'asatidz'` -> `PERMISSION_DENIED`
4. Santri attempting to update `/users/{uid}` to escalate `role` from `'santri'` to `'asatidz'` -> `PERMISSION_DENIED`
5. Santri A attempting to read Santri B's `/santri/{otherId}` PII -> `PERMISSION_DENIED`
6. Santri attempting to list `/asatidz` -> `PERMISSION_DENIED`
7. Santri attempting to create `/transferProofs/{id}` with `status: 'Disetujui'` directly -> `PERMISSION_DENIED`
8. Santri attempting to modify `/keuangan/{id}` -> `PERMISSION_DENIED`
9. Shadow field injection (`isVerified: true`) on `/progressLogs/{id}` -> `PERMISSION_DENIED`
10. Oversized 1MB string injected into `nama` or document ID -> `PERMISSION_DENIED`
11. Spoofed `createdAt` timestamp in the past on `/syahriahPayments/{id}` -> `PERMISSION_DENIED`
12. Mutating `createdAt` on `/santri/{id}` update -> `PERMISSION_DENIED`
