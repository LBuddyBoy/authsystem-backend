import app from "#app";
import db from "#db/client";

const PORT = process.env.PORT ?? 3000;
const HOST = process.env.HOST ?? "127.0.0.1";
 
await db.connect();

app.listen(PORT, HOST, () => {
  console.log(`Listening on port ${PORT}...`);
});
