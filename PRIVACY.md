# Privacy

Undeclared runs on Atlassian Forge. It has no server of its own, no analytics and no connection to any outside service.

**What it reads.** The summary, description, attachments and status of the Jira work items you open it on, the Confluence page linked as their label spec, and the names and account IDs of the people who decide, release or own a zone.

**What it stores.** In Forge storage, on Atlassian's infrastructure: for each compared label, the title of the work item, the names and IDs of the two files, the requested changes, the title and address of the spec page, the findings with the label text they quote, the decisions with their reasons, the release with the file's SHA-256 fingerprint, and a history of the last 40 steps with display names. It also sets one property, `undeclared`, on the work item with the result. The files themselves are not copied: they stay in Jira. When a proof has errors, one small picture of it with the errors marked is kept until the correction list is written, so that it can be attached there.

**Where files are opened.** In the browser of the person who opened the label, with that person's own Jira access.

**Rovo.** If you ask the Label Proof Checker agent, or a connected MCP client, about a label, the findings of that label are passed to it. It gets no files, and only labels you can see yourself.

**Names.** The app stores the display names and account IDs of the people who decide, release or own a zone. Once a week it reports those account IDs to Atlassian, as Atlassian asks of every app that keeps names, and changes or erases the name when a person has changed or closed the account.

**Logs.** The app writes a log line when a step fails or is refused: the name of the step and the message the user sees. That message can contain a file name, a zone name or the name of the zone's owner. The files and the label text are not logged on purpose. Forge keeps these logs, and a site admin can turn off access to them.

**Deleting data.** Uninstalling the app removes its storage under Atlassian's Forge data policy. The work items and Confluence pages it created are yours and stay.

Questions: open an issue in the repository.
