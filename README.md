# maintainermate-stellar

Stellar ecosystem triage rules and integration for MaintainerMate.

## Purpose

Rule packs for Stellar and Soroban repositories, layered on top of the [MaintainerMate core triage engine](https://github.com/maintainermate/maintainermate). The goal is to give Stellar maintainers triage that understands their stack, not just generic PR and issue signals.

## Planned rule packs

- **Soroban change detection** — detect pull requests that touch Soroban smart contracts and route them for contract-aware review.
- **Unsafe invoke patterns** — flag risky contract invocation patterns in PR diffs, such as unguarded cross-contract calls or missing authorization checks.
- **Area labels** — label PRs and issues by area: `contracts`, `SDK`, and `docs`, based on the paths and content they touch.
- **Secret-key scanning** — flag hardcoded Stellar secret keys (`S...`) appearing in diffs before they are merged.

## Planned Stellar integration

Integration with Stellar RPC and Horizon to verify claimed testnet transactions in PR descriptions: when a contributor cites a testnet transaction hash as evidence that a change works, MaintainerMate can check that the transaction exists on testnet and report the result in its triage summary.

## Status

Early development. The initial rule packs and Horizon verification are tracked in this repository's issues.

## Core repository

The triage engine lives in [maintainermate/maintainermate](https://github.com/maintainermate/maintainermate). Contributions welcome.
