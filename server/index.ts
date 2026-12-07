import 'dotenv/config';
import { createApp } from './app.ts';
import { getDb } from './db.ts';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const db = getDb();
const app = createApp({ db, serveStatic: true });

app.listen(PORT, HOST, () => {
  console.log(`Kirana Voice server listening on http://${HOST}:${PORT}`);
});
