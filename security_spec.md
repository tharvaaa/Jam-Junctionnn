# Security Specification — JAM JUNCTION Studio Console

## 1. Access Control Model
- **Authentication**: Google Sign-In (`GoogleAuthProvider` with `signInWithPopup`).
- **Authorized Admins (Allowlist)**: Only verified Google accounts matching:
  - `narkhedeatharva2106@gmail.com`
  - `vinod.narkhede@gmail.com`
- **Deny Default**: All unauthenticated users and any Google account outside the two allowlisted emails are denied both read and write access across all collections (`bookings`, `studio_notes`, `mail`).

## 2. Data Invariants
1. Every document ID in `bookings`, `studio_notes`, and `mail` must match `^[a-zA-Z0-9_\\-]+$` and be `<= 128` characters.
2. `bookings` require `clientName`, `date`, `timeSlot`, `type`, `finalRate`, `hours`, `totalAmount`, `status`, `createdAt` with strict type, enum, and size bounds; shadow/unknown fields are blocked on creation via `keys().hasOnly(...)`.
3. `studio_notes` require `title`, `content`, `category`, `updatedAt` with strict size and enum bounds.
4. `mail` logs require `to`, `subject`, `body`, `status`, `createdAt` with strict size and enum bounds.
5. `createdAt` on `bookings` and `mail` is immutable after creation (`incoming().createdAt == existing().createdAt`).

## 3. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/bookings/b1`.
2. Authenticated user with non-allowlisted email (`attacker@gmail.com`, `email_verified: true`) reading `/bookings/b1`.
3. Spoofed allowlisted email with `email_verified: false` accessing `/bookings/b1`.
4. Invalid document ID containing path traversal or oversized string (>128 chars).
5. Creating a booking with a shadow field (`isAdmin: true`).
6. Creating a booking with `hours: 0` or negative `totalAmount`.
7. Creating a booking with invalid `type: "Party"` or invalid `status: "Deleted"`.
8. Creating a booking with oversized `clientName` (>150 chars).
9. Updating a booking to alter immutable `createdAt`.
10. Creating a `studio_notes` document with invalid category or oversized `content` (>5000 chars).
11. Unauthenticated or non-admin user reading `/mail/{mailId}` containing client phone PII.
12. Updating a `bookings` document to inject an unknown field or invalid `status`.
