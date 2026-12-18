import { boardTerm } from "./boardTerm";
import { organization, resource } from "./directory";
import { page, post } from "./editorial";
import { event } from "./event";
import { editorialBody, publicImage, publicLink } from "./shared";
import { governingDocument } from "./governingDocument";
import { siteSettings } from "./siteSettings";

export const schemaTypes = [
  siteSettings, page, event, post, boardTerm, resource, organization, governingDocument,
  editorialBody, publicImage, publicLink,
];
