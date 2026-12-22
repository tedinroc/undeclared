# Undeclared

**Before a label goes to print, Undeclared compares the printing company's proof with the approved label, the request in Jira and the spec in Confluence. It blocks the changes nobody asked for.**

![Four errors found on a printer's proof](docs/img/light-table.png)

**[Watch the film (2:20)](https://youtu.be/xr-wWpygWWk)**

A proof is the file a printing company sends back for a last check before it prints. The team asked for three changes. Did the printer make those three, all three, and nothing else? A compare tool lists what is different. It does not know which differences somebody asked for. Undeclared reads that from three sources:

| Source | Where it lives | What it says |
|---|---|---|
| The two files | Attachments on the Jira work item | What is really printed: every pixel, every word, the number in the bars of the barcode |
| The request | Bullets under **Declared changes** in the work item | What the team asked for |
| The label spec | A table on a Confluence page | Each zone of the label, what it must say, and who owns it |

A difference passes when it was requested, matches the spec, **and** a person has looked at how it is printed. Everything else stops the label, with a number, a place on the label, both versions side by side, and an owner.

## Try it in five minutes

You need a Jira Cloud site where you are an admin, with at least one space. A free site is enough. No API key and no other account.

1. Open the [installation link](https://developer.atlassian.com/console/install/53ee27e6-664c-4e4d-a609-cb54241be55d?signature=AYABePYsJa%2B9%2F3TSkl8Gw5%2Bb4sgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAAMdpsVtPk5CUU53AaWhfywL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJKkP3bzVYb2pku5yZkYUOzz0wjRVr6qHrru5IltpDOs9ZTOOUo0wFtAzVggQGLxaDIFqTluW8tTBbZGHUCstc2tdg%3D&product=jira&product=confluence), press **Get app**, choose your site, tick **Confluence** if the site has it, and press **Install**. In Jira, open **Apps > Undeclared**.
2. Choose a space and press **Create a sample label**. The app makes one work item, the label spec, an approved PDF and a printer's proof with four errors in it. All names on the samples are fictional.
3. The light table opens with the errors: one panel says 5 mg where the label says 0.5 mg, the barcode is another product's, a requested warning is missing, and one letter in the address is wrong. Switch between **Proof**, **Overlay**, **Swipe** and **Blink**.
4. Press **Test the checker on this proof** and click any print on the label to erase it. The app has to find it. Press **Stop testing**, then **Close**.
5. In the green line, press **Open the work item**. Press **Ask Rovo**, press the name **Rovo** at the top of the chat, type *Label* in the search field, choose **Label Proof Checker** and ask: “Why is this label blocked, and what happens next?” Then ask: “Write the correction list for the printer”, and press **Confirm selected**. Without Rovo, skip this step.
6. On the work item open **Undeclared** in the right column, below Details, and press **Open light table**. If the agent did not write the correction list, press **Write the correction list**.
7. Press **Attach the corrected sample proof**. The errors are gone and three requested changes are left to look at. Press **It looks right** on each, then **Release for print**.

**Your own label.** Attach an approved PDF to any work item, open **Undeclared** there and press **Set up the zones**. The app proposes the zones and their text from the PDF. You set the new wording, name the owners and press **Save … zones** at the top right (the button shows how many), and it writes the spec. The window closes. Attach the next version of the file, then list what may change under **Declared changes** or press **Nothing may change. Compare now**. If the button is not there yet, press **Check again**.

**The gate.** To let Jira itself refuse a label that is not released, open the status menu on a label's work item, then **View workflow** and **Edit workflow**. Select the arrow that sends a label to print (in a team-managed space, click the black **Any** label beside that status), press **Add Rule**, choose **Undeclared** on the left, select **Label proof is released (Undeclared)**, then **Select** and **Add**. Press **Update workflow**, and **Save** if Jira asks for the work types. A released label goes through; one with errors is refused, and Jira says why. The rule applies to every work item that uses the workflow, so try it in a test space first.

**With Confluence.** Tick Confluence when you install the app, and the label spec becomes a Confluence page. Without it, the spec is a table in the work item. To connect it later, a site admin opens Atlassian Administration, then **Apps > Sites > your site > Connected apps**, presses **View app details** for Undeclared, opens **Connections** and presses **Connect** next to Confluence. The app says on its own page when Confluence is not connected.

| Jira refuses a label that is not released | Rovo explains, a person confirms, Rovo writes |
|---|---|
| ![Jira refuses Send to print while the label has errors](docs/img/jira-says-no.png) | ![The Rovo agent lists the errors and writes the correction list after a person confirms](docs/img/rovo.png) |

## What is in the app

- **Light table** (`jira:issuePanel`, `jira:issueContext`): comparison, findings, decisions, release. The sidebar of the work item shows the result without opening it.
- **Queue** (`jira:globalPage`): every compared label, its result and who it waits for.
- **Workflow validator** (`jira:workflowValidator`), "Label proof is released (Undeclared)": put it on the transition that sends a label to print. It refuses the transition while there are errors, while nobody has released the label, when a newer file has been attached, or when the request or the spec was edited after the comparison.
- **Rovo agent** (`rovo:agent`, `rovo:skill`), "Label Proof Checker": says which labels are blocked, why, and who decides. When asked, it writes the correction list for the printer as a linked work item. It has no tool that accepts a difference or releases a label.
- **MCP tools** (`rovo:mcp`): the same three tools, `list-label-proofs`, `get-label-proof` and `send-label-back`.

## Who may decide what

| Finding | Closed by |
|---|---|
| Wrong words, wrong or unreadable barcode, text that is in the file but cannot be seen, a requested change that is missing | Only by a corrected proof |
| A request that contradicts the spec, or that names a zone the spec does not have | Only by a corrected request or spec |
| A visual change nobody asked for, a requested change that is printed unlike the rest (smaller, paler, another colour, crossed by a line), or a request that was edited after the proof had been compared | A corrected proof, or the zone's owner with a written reason |
| A requested change that matches the spec | A person who looks at it and confirms how it is printed |
| A requested change in a zone where the words cannot be compared | A person who confirms that they read every word |

If the spec names an owner with an Atlassian account, only that person can accept an unrequested change in that zone, and in a critical zone nobody else can confirm a requested one either. In a critical zone without a linked owner nobody can accept an unrequested change: name the owner first. In a standard zone without a linked owner, anyone who may edit the work item can accept an unrequested change in looks, with a reason. A release stores the person, the time and the SHA-256 fingerprint of the released file.

## How the comparison works

1. **Read.** pdf.js draws both files in the browser and reads their words with positions. PNG, JPG, WebP and SVG files work too, without words.
2. **Register.** If the printer put the label on a larger sheet with crop marks and colour bars, the app finds the label by its words and leaves the rest out. The proof is then shifted, turned and scaled by small amounts until it lies on the approved label. The proof of another label is refused.
3. **Compare pixels.** Differences in brightness and colour that a small position error cannot explain are grouped into regions.
4. **Read the zones.** The words in each zone are compared with the spec, and the barcode is decoded from its bars, in any of the four directions, not from the digits under it. In zones where a change was requested, the app also compares how it is printed: size, colour, weight, lines through the text, the height of the bars.
5. **Reconcile.** The Forge backend reads the request and the spec again and decides what each difference means. The rules are in [`src/reconcile.js`](src/reconcile.js), with no model involved. The same input always gives the same result.

[`docs/benchmark.md`](docs/benchmark.md) lists 26 kinds of alterations nobody asked for, in nine file forms, and what the app caught. [`docs/requested-zones.md`](docs/requested-zones.md) lists 25 kinds of damage inside zones where a change was requested, including the ones that pictures without live text hide. Make them again with `node scripts/benchmark.mjs` and `node scripts/looks-check.mjs`.

## Data and permissions

The app has no server of its own and calls no outside service. Files go from Jira through Forge to the browser of the person who opened them, and to no outside service. Forge storage holds the results (findings, decisions, releases) and, until the correction list is written, one small picture of the proof with the errors marked. See [PRIVACY.md](PRIVACY.md).

| Scope | Why |
|---|---|
| `read:jira-work`, `write:jira-work` | Read the request and the files; create samples, corrections and links |
| `read:jira-user` | Name the person who decides; choose owners |
| `read:page:confluence`, `write:page:confluence`, `read:space:confluence` | Read and write the label spec |
| `storage:app` | Keep the results |
| `report:personal-data` | Tell Atlassian once a week whose names are stored, so that they can be changed or erased |

Confluence is optional. On a site without it, the spec is a table in the work item.

## Limits

- The comparison runs in the browser of the person who opens the label. The backend decides what the measurements mean, but it does not measure again. Treat it as a careful second reader for your process, not as a certified inspection system.
- Barcodes: EAN-13 and UPC-A are read from their bars. Other codes, such as DataMatrix, are compared as pixels.
- A sheet with crop marks is understood for one-page PDFs with live text. For outlined type or a picture, attach the artwork at trim size.
- PDF is the best form. A picture under 1,600 pixels wide gets a warning, and one under 1,000 pixels is refused.
- Words are compared where the PDF has live text. Text that was turned into outlines is compared as pixels.
- Up to 4 pages and 30 MB per file. Password-protected files are refused.
- The benchmark uses altered versions of the two sample labels. It is a regression test, not a study.

## Develop

```bash
npm install && npm --prefix static/ui install
npm test
npm --prefix static/ui run build
npx forge register && npx forge deploy && npx forge install
```

`art/make.mjs` draws the sample labels. `scripts/ui-check.mjs` walks through the interface against a mock of the Forge bridge.

Built by Ted Chen for Codegeist 2026, with AI coding assistance (Claude). [MIT](LICENSE). Bundled: pdf.js (Apache 2.0), React (MIT), Inter (SIL Open Font License 1.1). The fonts and character maps that come with pdf.js keep their own licenses, see [`static/ui/public/pdf`](static/ui/public/pdf).
