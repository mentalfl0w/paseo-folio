# Folio for Paseo

[简体中文](README.zh-CN.md) · [Architecture](docs/architecture.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

Folio turns a folder in [Paseo](https://paseo.sh) into a workspace for reading documents, asking questions and reviewing revised files. Choose an assistant already configured in Paseo, or start by browsing files.

![Folio in Office mode with the task composer, file search and deliverables](docs/images/home-en.png)

## Install

**Preview** · Tested with the Paseo Web client and a local 0.22.4 daemon on Linux. The plugin declares support for 0.22.4 through 0.22.x. Native Windows installation is still being tested.

### Install in Paseo

On the computer running the Paseo daemon, install Node.js 22.16.0 or later and make sure Paseo can find `npm` on its PATH. Choose one installation method per host.

1. Open **Settings → Plugins** for the target host and choose **More plugin actions → Install from source**.
2. Paste `npm:@mentalfl0w/paseo-folio` into **Plugin source** and select **Install**.
3. Check the host and plugin name (**Paseo Folio**). Plugins can access local resources. Select **Allow** only if you trust the source.
4. Return to your workspace and select **Office mode** in the sidebar.

You can also install the same package from the host terminal.

```sh
paseo plugin install npm:@mentalfl0w/paseo-folio
```

### Other installation methods

**Local directory** · Run these commands in a permanent location.

```sh
git clone https://github.com/mentalfl0w/paseo-folio.git
paseo plugin install ./paseo-folio
```

Alternatively, extract the source ZIP, rename the folder containing `paseo-plugin.json` to `paseo-folio` and run the second command from its parent. Keep that folder in place. The document engines are prebuilt.

**Windows option** · With Node.js 22.16.0+ and the Paseo CLI on PATH, extract the whole project and run `windows/Install-Folio.cmd` instead of the installation command. This copies the plugin into `%LOCALAPPDATA%\PaseoFolio\current`.

## Try a document

In Office mode, choose a workspace, then use **Files** for documents and deliverables, **Chats** for conversations, or **Tasks** for ongoing work. In chat, **Office tools** opens files, deliverables or tasks in the same workspace. On desktop Web, **More tools** in the sidebar restores hidden Git shortcuts.

On the Web home screen, use **+ → Upload files or images** for up to eight local files (25 MB each). Files stay on your device until you press **Send**. **Reference a file** shares a workspace path and any chosen excerpt. **Skills and commands** lists what the selected provider reports for this workspace. You can remove a selection before sending. Reloading clears local file selections.

Drop files on the home composer or paste an image. Select a card to preview it and use the arrows to switch files. Preview supports images, text, PDF, DOCX, XLSX and PPTX up to 8 MB. Paseo handles follow-up uploads. In Paseo Web 0.22.4, select a file below its message to reopen it after closing the tab or restarting. **Sent files** includes up to 128 recent upload messages while the host retains the files. Folio reads the current chat’s upload identifiers from the host’s local timeline in read-only mode. If that storage format is unavailable, only first-message receipts and native previews remain available after restart.

1. Choose a folder with a sample document. Use **Browse files** to start without a model. For chat, select a configured assistant and model. Connection tests send a real request and can incur charges.
2. Open **Files → Library** to preview a file, or **Files → Search** to search inside documents. In the composer, select a filename to preview it or use × to remove it. Switching views in the same workspace retains attachments in memory. Recheck permissions before sending. In a supported reader, select a passage and quote it in chat. Review the excerpt before sending. Open the quote to return to the source when it can be located.
3. For a task spanning conversations, create a task in **My tasks**. Add steps and materials. Preview what will be carried into a new chat before continuing.
4. In **Files → Deliverables** or a saved task with related files, track a file and compare it with the saved version. Verify the actual file before approving. Untracking keeps the file. Approval records your review and does not publish the document.
5. Open the latest linked DOCX draft in Folio and choose **Review AI edits**. Select a marked passage or use **Previous** and **Next**. **Accept** and **Reject** advance to the next undecided edit. Check **Merge preview** before creating a separate copy. This comparison uses two recorded versions and supports up to 60 DOCX changes per merge.

**From a file to an approved output.** Select a passage and choose **Ask about selection**. Check the chat name or choose another chat before sending. Click the quote in the conversation to return to the source. Choose **Save and review** to open the tracked copy directly. **Save partial copy** keeps undecided changes for later. Once all changes are resolved, choose **Save merged copy** and **Approve and track**. Approval records that exact version in **Deliverables** without sending it to anyone. If the file has changed, reopen it and review it again.

**Word Track Changes.** In Folio’s desktop or web reader, select text within one DOCX paragraph or table cell and choose **Revise selection**. Type a replacement or choose **Rewrite with AI** and check the result. **Save and review** writes native Word revisions attributed to Folio. **Details** under **Word revisions** shows authors and dates. Accept or reject individual edits and choose **Save merged copy** when finished. Pending changes stay in the copy. The original is kept.

Folio preserves existing run styles across ordinary text edits and estimates the style of new characters from surrounding text. Review the result in Word for exact pagination. When revising again, the editor uses the current text without pending deletions. Unrelated revisions remain pending. To replace a previous insertion, check the box to accept that change in the new copy first. Rejecting the new change restores the last wording. Open the previous file for earlier history. Use smaller selections around separate changes, fields or bookmarks. Use Word for structural table changes, moves, style revisions, protected documents or more than 1,000 review items. Headers and footers are preserved outside the review view.

![A document open in Folio’s reader](docs/images/reader-en.png)

## Reuse work across chats

- On Home or in a chat, choose **+ → Quote a past chat**. Search by a phrase, check the excerpt and quote it into the draft. You can remove it before sending. The Office sidebar also offers message search for the current workspace. **Open chat** opens the source conversation. Exact positioning depends on whether Paseo has loaded the message.
- Search covers user and assistant text in up to 50 recent chats in the same workspace and directory, up to five pages per chat. Archived chats, tool logs and background sessions are excluded. Partial results are marked. Folio does not build a separate transcript index.
- In the workspace menu **… → Workspace preferences**, set instructions for new chats started from Home. Remove the instructions card to skip them once. In the Home model picker, choose **Set as workspace default** to remember the current provider and model. Pinned files appear first when choosing references. Select them to include them.
- Agent search is off by default. Enabling it allows new compatible sessions to request up to six excerpts per search through `folio_chat_search`. These excerpts can reach the model provider. Turning it off blocks subsequent calls but cannot retract content already sent. Manual quoting works independently.

## Workflows and workspace skills

Open a saved task and choose **Save as workflow**. Review its name, steps and requirements. Replace changing details with fields such as `{{project}}` or `{{deadline}}`. Only this text is saved in workspace metadata. Remove private details first.

Under **My tasks → Workflows**, fill the fields and choose **Use workflow**. Review the new task and link fresh files. Checkmarks, linked chats, file references and permissions are not copied. **Continue in new chat** prepares the first unfinished step for review. Send when ready. Workflows do not run unattended.

In **+ → Skills and commands**, native commands come from the current agent. **Workspace skills** lets you import or update a trusted UTF-8 Markdown file on desktop or web. Include a front matter `name` or an H1 heading and up to 10,000 characters of instructions. Preview the text before installing. Importing the same name updates the instructions after confirmation and preserves the enabled state.

These workspace skills insert editable text into a draft across providers. They do not install scripts, fetch supporting files, register provider commands or change provider permissions. Disabling or deleting a skill does not remove text already inserted.

## Schedules and connections

- Open **My tasks → Schedules** or **Schedule** in a saved task. Choose an agent, model, time and run limit. Review the exact prompt and folder before confirming. A task supplies text only. Linked files, approvals, one-off MCP selections and chat history are not copied.
- Folio uses the host's official Paseo CLI and daemon scheduler. Keep the host and daemon online and the CLI available on PATH. Each run creates a separate unattended chat in that directory, can modify files and may incur charges. The schedule remains in Paseo even if Folio is disabled. Remove unwanted schedules before uninstalling. Avoid secrets in prompts, which pass through CLI arguments.
- Review the latest ten runs, open their chats or pause and resume a schedule. Manual runs count toward the limit. Check files before retrying a failed run. If the limit is reached, revise and schedule again. Long runs can outlast the UI request. Refresh before resubmitting. Folio requests a native notification when the scheduled agent's turn ends. Delivery depends on Paseo and device settings.
- Before sending, open **+ → Connections · MCP**. Save a trusted Streamable HTTP endpoint to the workspace, then apply it to this chat. Addresses are visible in workspace metadata. Use HTTPS or host loopback HTTP without credentials, secrets, queries or fragments. Remove a draft card to omit that connection. Deleting an address does not disconnect existing chats.
- In a chat, **+ → More office tools → Connections and tools · MCP** shows requested names, startup capabilities and recent calls. Some agents discover tools on demand. Check the call result before relying on the answer.

## What to expect

| Area | Behavior |
| --- | --- |
| Documents | Read DOCX, XLSX, PPTX and PDF. Text extraction, editing and comparison depend on format. Verify complex formatting, charts, scans and tracked changes in the original application. |
| Assistants | Paseo supplies providers, models and permissions. A listed model may lack file tools. Check **Office settings → Plugins and advanced settings** for call results. |
| File access | Enable **Allow file access** for Folio tools on a task. This switch does not revoke a provider’s own file tools. Excerpts and tool results may be sent to the selected provider. |
| Recovery | A refresh can restore prompt text in this tab. Recheck the model, attachments and permissions. Save long-running work in **My tasks**. |
| Accessibility | Use Paseo’s Appearance settings for interface and content sizes. Reader zoom is separate. Folio follows the host language and theme. |

If the assistant describes a file without a successful read, try a verified excerpt from **Library**. If a document has moved or changed, check its location and reselect it. When a send is interrupted, check recent chats before retrying.

## Update or roll back

**npm installs** · Open **Settings → Plugins → Installed**. Paseo checks the npm `latest` tag, even if you originally installed with `@next`. When an update appears, save your work, review the version change and select **Update**. To check and update from the host terminal, run

```sh
paseo plugin update paseo-folio --check
paseo plugin update paseo-folio
```

For a Git install, save your work, run `git pull --ff-only` inside the project, then `paseo plugin reload paseo-folio`. For a manual install, back up the old folder before replacing it at the same path. Restore that backup and reload to roll back.

For the Windows installer, run the new **Install-Folio.cmd** to update, **Check-Folio.cmd** to inspect versions or **Rollback-Folio.cmd** to switch back. An interrupted upgrade may leave an update lock. Check for a running installer and back up the managed folder before recovery. Rollback only switches plugin code. It cannot undo file edits or changes to workspace data.

## Development

Use Node.js 22.16.0+ and npm. Run `npm ci` and `npm run check` to type-check, test and pack the plugin into `dist/`. See [the architecture guide](docs/architecture.md) for the host boundary, document engines and release checks.

Folio’s original code is licensed under [MIT](LICENSE). Included libraries and adapted components keep their [own licenses](THIRD_PARTY_NOTICES.md).
