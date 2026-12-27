# Folio for Paseo

[简体中文](README.zh-CN.md) · [Architecture](docs/architecture.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

Folio turns a folder in [Paseo](https://paseo.sh) into a workspace for reading documents, asking questions and reviewing revised files. Choose an assistant already configured in Paseo, or start by browsing files.

![Folio in Office mode with the task composer, file search and deliverables](docs/images/home-en.png)

## Install

**Preview** · Tested with the Paseo Web client and a local 0.22.4 daemon on Linux. The plugin declares support for 0.22.4 through 0.22.x. Native Windows installation is still being tested.

1. Start your local Paseo daemon. Confirm that `paseo plugin ls --json` works on the host.
2. Put the project in a permanent location. With Git and the Paseo CLI, run

   ```sh
   git clone https://github.com/mentalfl0w/paseo-folio.git
   paseo plugin install ./paseo-folio
   ```

   Alternatively, extract the source ZIP, rename the extracted project folder to `paseo-folio` and run the second command from its parent. Keep that folder in place. The checked-in document engines are ready to use.
3. Reopen Paseo, review the plugin trust request and choose **Office mode**. Only enable code you trust. A plugin runs on your host and has access to local resources.

**Windows option** · With Node.js 22.16.0+ and the Paseo CLI on PATH, extract the whole project and run `windows/Install-Folio.cmd` instead of the installation command. This copies the plugin into `%LOCALAPPDATA%\PaseoFolio\current`. Use one installation method per host.

## Try a document

1. Choose a folder with a sample document. Use **Browse files** to start without a model. For chat, select a configured assistant and model. Connection tests send a real request and can incur charges.
2. Open **Library** to preview a file, or **Find files** to search inside documents. In a supported reader, select a passage and quote it in chat. Review the excerpt before sending. Open the quote to return to the source when it can be located.
3. For a task spanning conversations, create a task in **My tasks**. Add steps and materials. Preview what will be carried into a new chat before continuing.
4. In **Deliverables**, track a file and compare it with the saved version. Verify the actual file before approving. Untracking keeps the file. Approval records your review and does not publish the document.

![A document open in Folio’s reader](docs/images/reader-en.png)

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

For a Git install, save your work, run `git pull --ff-only` inside the project, then `paseo plugin reload paseo-folio`. For a manual install, back up the old folder before replacing it at the same path. Restore that backup and reload to roll back.

For the Windows installer, run the new **Install-Folio.cmd** to update, **Check-Folio.cmd** to inspect versions or **Rollback-Folio.cmd** to switch back. An interrupted upgrade may leave an update lock. Check for a running installer and back up the managed folder before recovery. Rollback only switches plugin code. It cannot undo file edits or changes to workspace data.

## Development

Use Node.js 22.16.0+ and npm. Run `npm ci` and `npm run check` to type-check, test and pack the plugin into `dist/`. See [the architecture guide](docs/architecture.md) for the host boundary, document engines and release checks.

Folio’s original code is licensed under [MIT](LICENSE). Included libraries and adapted components keep their [own licenses](THIRD_PARTY_NOTICES.md).
