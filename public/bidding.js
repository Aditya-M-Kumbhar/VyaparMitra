import { openWorkspace } from "./workspace.js";

const demo = new URLSearchParams(location.search).get("demo") === "1";
const portal = demo ? "/?demo=1" : "/";
document.querySelector("#bid-portal").href = portal;
document.querySelector("#bid-back").href = portal;
const language = localStorage.getItem("retail-tour-language") || "en";
await openWorkspace("retailer", language, "offers");
