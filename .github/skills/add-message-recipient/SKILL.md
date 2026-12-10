---
name: add-message-recipient
description: Add a new "hi <name>" message page (e.g. /hismith) where visitors leave a message for one of the kids. Use when asked to add a recipient or a hi<name> page.
---

# Add a message recipient

Message pages share one server endpoint (`POST /api/messages/:recipient`) and one React
component (`MessagePage`). Adding a recipient is a configuration change plus a route; no new
server code is needed.

1. **Server `.env`:** add the lowercase name to `MESSAGE_RECIPIENTS`, e.g.
   `MESSAGE_RECIPIENTS=john,smith`. Update the example in `server/.env.example` if it helps.
   Remind the user to update the `.env` on the deployed server as well; it isn't in git.
   Unknown recipients get a 404.
2. **Route:** add an entry to `web/src/router.tsx`, copying an existing recipient route:

   ```tsx
   {
     path: '/hismith',
     element: (
       <MessagePage
         recipient="smith"
         title="Messages for Smith!"
         placeholder="..."
       />
     )
   }
   ```

   Ask the user for the title and placeholder text instead of inventing them.

3. **Storage:** nothing to do. Messages are saved as
   `<DATA_DIR>/<recipient>-messages/<recipient>-message-<timestamp>.txt`, and the folder is
   created on the first message.
4. **README:** add the new path to the feature table in `README.md`.
5. **Verify:** `npm run typecheck && npm run lint && npm test && npm run build`. Then with
   `npm run dev` running, open `http://localhost:3000/hi<name>` and submit a message.
