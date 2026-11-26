// Compiles actionscript/Fight.as into src/assets/petContainer.swf with the Apache Flex SDK.
// FLEX_HOME must point to the SDK; PLAYERGLOBAL_HOME defaults to $FLEX_HOME/frameworks/libs/player.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const output = join(root, "src/assets/petContainer.swf");
const flexHome = process.env.FLEX_HOME;
if (!flexHome) {
  console.error("FLEX_HOME is not set. Point it to an Apache Flex SDK 4.16.1 directory.");
  process.exit(1);
}

execFileSync(join(flexHome, "bin", process.platform === "win32" ? "mxmlc.bat" : "mxmlc"), [
  "-source-path=.",
  // The default metadata date is the build date in the system locale.
  "-metadata.date=1970-01-01",
  `-output=${output}`,
  "Fight.as",
], {
  cwd: join(root, "actionscript"),
  stdio: "inherit",
  env: {
    ...process.env,
    PLAYERGLOBAL_HOME: process.env.PLAYERGLOBAL_HOME ?? join(flexHome, "frameworks/libs/player"),
  },
});

// mxmlc also stamps the compile time into the ProductInfo tag. Zero it so identical sources
// produce identical bytes, which keeps the hashed asset name in dist stable.
const swf = readFileSync(output);
if (swf.toString("latin1", 0, 3) !== "CWS") throw new Error("Expected a zlib-compressed SWF");
const body = inflateSync(swf.subarray(8));
let offset = Math.ceil((5 + 4 * (body[0] >> 3)) / 8) + 4;
let stamped = false;
while (offset < body.length) {
  const header = body.readUInt16LE(offset);
  let length = header & 0x3f;
  offset += 2;
  if (length === 0x3f) {
    length = body.readUInt32LE(offset);
    offset += 4;
  }
  if (header >> 6 === 41 && length === 26) {
    body.fill(0, offset + 18, offset + 26);
    stamped = true;
  }
  offset += length;
}
if (!stamped) throw new Error("ProductInfo tag not found");
writeFileSync(output, Buffer.concat([swf.subarray(0, 8), deflateSync(body, { level: 9 })]));
