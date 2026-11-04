import { app } from "./src/app.js";
import { db } from "./src/db.js";

const port = process.env.PORT || 3000;
await db();
app.listen(port, () => console.log(`Lab Jev escuchando en http://localhost:${port}`));
