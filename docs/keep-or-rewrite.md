# What we kept from the prototype and spike

| Source | Decision | Why |
| --- | --- | --- |
| Sample page text (`model.ts`) | Kept | The brief names it as the source. Unclear field names such as `ad` became `stall1About`. |
| Page building (`model.ts`) | Kept, with placement rewritten | Rebuilding the page from changes is the core idea. It now remembers every section above a spot, not one, so hiding a neighbor no longer drops a section to the bottom. |
| Covered and waiting reasons (`model.ts`) | Rewritten in DEV-205 | Every switched-on change now has a reason, and a covered change names the one you can see. |
| Page display, text editing and styles (`main.tsx`, `style.css`) | Restructured | The look and typing behavior are right, but everything was in one file. |
| Sync checks (`sync.test.ts`) | Kept and extended | They now run the app's own connection code instead of a separate test client, and check the resulting page as well as agreement. |
| Page room (`worker.ts`) | Rewritten | It trusted the name in the address, opened a room for any link and let a resend ID replace a field name. |
| Scripted Sam and Claude (`main.tsx`) | Left behind | Recorded collaborators come in DEV-212, with the script on the server. |

## Main choices

- **The author comes from the connection.** A browser sends its secret token once, when it connects. Any author named in a change is dropped. Only a hash of the token is stored.
- **Resending is always safe.** A browser can't tell a lost edit from a lost confirmation, so it resends. The unique `ref` means the room stores it once.
- **One unsent edit at a time.** Each waits for its answer. The cost is slower catching up after a long time offline. The benefit is that your own edits can't be stored out of order.
- **The database refuses to alter or delete a change.** Triggers enforce it, so a later bug can't break the rule by accident.
