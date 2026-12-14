import { defineCliConfig } from "sanity/cli";
import { dataset, projectId } from "./env";

export default defineCliConfig({
  api: { dataset, projectId },
  deployment: { appId: "px1ls3j9vkv556dejrhjlh5m" },
});