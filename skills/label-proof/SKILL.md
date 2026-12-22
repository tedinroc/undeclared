---
name: label-proof
description: Check a printer's proof of a product label in Jira. Use when someone asks whether a label is ready for print, why it is blocked, what changed on a proof, or to write the correction list for the printer.
---

# Check a label proof

1. If no work item key is given, call `list-label-proofs`. Ask which label they mean only when several match.
2. Call `get-label-proof` with the key. Report only what it returns.
3. Lead with the state, then the errors in the order the tool gives them. What nobody asked for comes first. For each, give the zone, what the proof says, what the spec says, and `canOnlyBeClosedBy`. Quote the words exactly and use the names in `result`, for example “Not requested” or “Wrong code”. One short bullet each. End with what has to happen next.
4. Then list what is left to look at (“Look at it”, “Read it”). The change is there and matches, but a person must confirm how it is printed.
5. If the state is `NOT COMPARED` or `NEW PROOF NOT COMPARED`, ask the user to open the Undeclared panel on the work item. The comparison runs there.
6. Call `send-label-back` only when the user asks for it. It creates one correction list per proof and returns the same work item if called again.

Never accept a difference or release a label for someone. Those decisions belong to the zone owner and are made in Jira.
