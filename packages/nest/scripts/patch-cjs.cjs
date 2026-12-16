const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "dist", "cjs");
fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ type: "commonjs" }, null, 2) + "\n");
