# Root cause analysis — December 25, 2026

Evidence: recent successful transport calls 5.267–9.762 seconds, two timeouts at roughly 10.5 and 3 seconds, two successful local greeting/quotation workflows, multiple llm_unstructured entries in simulated/review state, one intent made of every enumerated option. User received a reasoning transcript after supplying a short name. The existing 2.177s connectivity check did not test the actual conversation contract.

Application defects:
1. parseBusiness extracted any brace substring and accepted arbitrary non-JSON as a review draft. Sandbox forcibly marked every draft simulated. Invalid output was incorrectly logged as success.
2. Prompt example put pipe-delimited enum alternatives in literal JSON values. Exact validity was not enforced.
3. Single-model candidate skipped validation and allowed truncated output. CompleteDetailed did not inspect finish_reason.
4. Fast-path only accepted explicitly labelled name/site replies; short answers to its own questions unnecessarily invoked the provider.
5. Timeout allocation used 65% of remaining budget, leaving little usable time after retry backoff. This explains observed short attempt lengths; upstream latency remains variable.
6. Earlier office/location misclassification may persist in stored memory. Historical facts should be reviewed by staff; do not wipe valid customer records.

Research:
- FreeLLMAPI README https://github.com/tashfeenahmed/freellmapi documents automatic model routing and X-Routed-Via.
- FreeLLMAPI proxy/router https://github.com/tashfeenahmed/freellmapi/blob/main/server/src/routes/proxy.ts and https://github.com/tashfeenahmed/freellmapi/blob/main/server/src/services/router.ts show reasoning normalization and structured-output routing. The installed local version may differ.
- OpenAI structured outputs https://developers.openai.com/api/docs/guides/structured-outputs explains JSON mode versus schema enforcement. Gateway-independent validation must still be applied.
- Contextual slot workflow inspired by Rasa https://rasa.com/docs/pro/tutorial.
- FreeLLMAPI upstream project describes personal experimentation; verify provider terms, privacy and authorization before sending production customer data.

Design: strict parse whole final JSON, exact allowed intents, reject truncated/invalid output and suspicious internal-analysis language, never store raw failed output in customer history. Use JSON mode for auto-routed gateway by default, editable compatibility setting. Do not alter model, URL or key or force a provider. Local contextual field collection checks actual prior delivered/simulated question and syntax; complex replies still use model. Whole turn budget, meaningful retry window, no fallback reply on failure. Legacy unstructured/unsafe model messages redacted on startup; delivery status preserved where already sent. This cannot recall already sent output, and heuristic content checks cannot guarantee every plausible false claim is caught.

Quality evaluation: local and LLM execution counts separated, invalid responses counted as blocked/failed, actual served model when reported, sandbox-only test sessions with selectable/reviewable inbound replay. Explicit operator confirmation before accessing source messages, no automatic reuse of an entire transcript, no cross-contact mutation. Human evaluations stored independently, no automatic training or prompt changes. Use redacted customer text for provider testing. 
