import { openWorkspace } from "./workspace.js";

const demo = new URLSearchParams(location.search).get("demo") === "1";
const portal = demo ? "/?demo=1" : "/";
document.querySelector("#bid-portal").href = portal;
document.querySelector("#bid-back").href = portal;
const language = localStorage.getItem("retail-tour-language") || "en";
const restock = new URLSearchParams(location.search).get("view") === "restock";
if (restock)
  document.querySelector(".bidding-intro h1").textContent = "Restock by voice";
await openWorkspace("retailer", language, restock ? "draft" : "offers");
