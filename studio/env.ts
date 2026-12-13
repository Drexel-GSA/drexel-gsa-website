const configuredProjectId = process.env.SANITY_STUDIO_PROJECT_ID?.trim();

if (!configuredProjectId) {
  throw new Error(
    "Set SANITY_STUDIO_PROJECT_ID in studio/.env before starting Sanity Studio.",
  );
}

export const projectId = configuredProjectId;
export const dataset = process.env.SANITY_STUDIO_DATASET?.trim() || "production";
