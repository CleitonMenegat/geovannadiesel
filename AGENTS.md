# Architecture rules

- Shared clinic records and private clinic files use the same database-enforced approved-team predicate; this preserves staff collaboration while denying newly registered accounts.
- Access-control integration tests exercise the real Data API with isolated temporary users and records; this verifies deployed policies rather than a duplicated client-side permission rule.