# RepoLens AI

Explore a GitHub repository or local folder on your own computer. The example project, orbit/commerce, is a small source fixture to explore, with no payment processing or real customer information.

## Start on Windows

1. Install 64-bit [Node.js 24 with npm](https://nodejs.org/) and [Python 3.12](https://www.python.org/downloads/). Enable the Python launcher or add Python to PATH. Reopen your terminal after installation.
2. Extract the entire ZIP into a writable location such as your Documents folder. Keep the folders together. If you cloned the repository, open its root folder.
3. Double-click **Start-RepoLens.bat**. The first run needs internet for npm and pip. A Python virtual environment and server dependencies are installed inside this folder. The launcher builds the React interface on first use.
4. Keep the console open. The browser opens at http://127.0.0.1:3210. Press Ctrl+C in the console to stop.

On macOS or Linux, use the same prerequisites and run `python3 start.py` from the extracted folder. Linux may need the python3-venv package. If the browser doesn't launch, open the address manually.

## Try it

* Click anywhere on the Architecture map to expand it. Select a file to open its summary, dependencies and chat in the right panel. Choose **View source** and use **Back** to restore your graph selection and zoom.
* Ask **How does checkout work?** and open a cited line. Use the symbol selector below the editor to jump to a definition.
* In **Impact analysis**, choose server/models/Order.js. Trace its dependents back to the checkout screen.
* In **Investigate**, paste `at checkout (server/services/checkout.js:6:51)` to jump to the matching source.
* Use **Documentation** to save a Markdown reference. Use **Import repo** to index a folder or the default branch of a GitHub repository. Each import is a separate snapshot. Select a project above the left navigation. Delete snapshots and their chat history in Settings. The example is recreated if the last project is removed.

## Optional integrations

Copy .env.example to .env in the project root. Uncomment the settings you need, enter their values and restart. Keep .env private.

| Setting | Purpose |
| --- | --- |
| GEMINI_API_KEY | Enable generated answers. Questions, relevant paths, static links and source excerpts go to Gemini. Chat requires Gemini. Enter a session key in Settings or use this variable for automatic connection. |
| GEMINI_MODEL | Choose a generation model available to your key if the default is unavailable. Failed requests show an error without saving a reply. |
| GEMINI_EMBEDDINGS=true | With a key, also send the query and excerpts from up to 20 candidate files, up to 1,500 characters each, for semantic ranking. Optional GEMINI_EMBEDDING_MODEL selects the embedding model. Vectors are cached in memory. |
| GITHUB_TOKEN | Optional server-side token for approved repositories. Use read-only access limited to the projects you want to import. |
| GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET | Link a GitHub profile via Settings. Set the OAuth callback to http://127.0.0.1:3210/auth/github/callback. Profile sign-in alone does not grant private repository access. |
| MONGODB_URI | Switch storage to MongoDB with a dedicated database, e.g. mongodb://127.0.0.1:27017/repolens. Existing local snapshots stay in server/data. No automatic migration. |

## Scope and privacy

This is a single-user localhost application. GitHub linking does not isolate users or protect stored projects from other local users. Do not expose the services publicly. By default, snapshots and the latest 50 chat turns per project are stored in plain JSON under server/data. Remove sensitive code before import. File exclusions cannot detect every secret. Imported code is read as text and never executed by the analyzer.

The parser supports JavaScript, JSX, TypeScript, TSX and Python. Other included text files are searchable. The graph resolves file imports and some literal HTTP requests and routes. Dynamic calls, aliases, framework conventions and generated code can produce missing or incorrect links. Impact analysis estimates which files to inspect. Investigate looks up stack frames or error text. Verify suggested causes with tests. Gemini handles each message independently. Older local replies remain stored but are hidden from chat. Documentation is generated from the static index.

Import limits are 500 eligible files, 4 MiB of source, 256 KiB per file and 32 MiB compressed for GitHub downloads. Choose a smaller source folder if needed. GitHub requests may be rate limited.

## Development

* **web/** contains React, Tailwind, Monaco and React Flow. Run `python start.py --build` from the root after UI changes. For hot reload run `npm ci` then `npm run dev` in web while the launcher is running.
* **server/** contains Express, GitHub import, account linking and persistence. Run `npm test` there after initial setup.
* **engine/** contains FastAPI, Tree-sitter, NetworkX and Gemini retrieval. Run `../.venv/bin/python -m unittest` from engine on Linux or macOS. On Windows use `..\.venv\Scripts\python.exe -m unittest`.
* The launcher uses ports 3210 and 8210. If startup fails, check the first error in the console. For a clean dependency reinstall, stop the app and remove only .venv and server/node_modules, then relaunch. Keep server/data and .env private.
