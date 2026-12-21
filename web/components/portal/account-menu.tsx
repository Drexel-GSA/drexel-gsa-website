"use client";

import Link from "next/link";
import { DEPARTMENTS, photoUrl, type Me, type Member } from "./api";
import { Icon } from "./icons";
import { Avatar } from "./look";
import { PersonSheet } from "./person";
import { SignOut } from "./sign-in";
import { Sheet } from "./ui";
import "./account-menu.css";

function roleLabel(me: Me) {
  return me.superAdmin ? "Super Admin" : me.role === "admin" ? "Portal Admin" : me.title || "Board member";
}

/** Account identity never changes with a position preview. The controls operate on the signed-in user. */
export function AccountMenu({ me, via, onProfile, onPreview, previewLabel }: {
  me: Me;
  via: string;
  onProfile: () => void;
  onPreview?: () => void;
  previewLabel?: string | null;
}) {
  return (
    <div className="portal-account" aria-label="Your account">
      <button type="button" className="portal-account-identity" onClick={onProfile} aria-label={`Open my profile: ${me.name}, ${roleLabel(me)}`} aria-haspopup="dialog" data-account-profile-trigger>
        <Avatar name={me.name} department={me.department} photo={photoUrl(me)} size={40} />
        <span className="portal-account-identity-copy">
          <span className="portal-account-name">{me.name}</span>
          <span className="portal-account-position">{roleLabel(me)}</span>
          <span className="portal-account-profile-label">My profile</span>
        </span>
        <Icon name="arrow" className="size-4" />
      </button>
      <div className="portal-account-actions">
        {onPreview && (
          <button type="button" className="portal-account-action" onClick={onPreview} aria-haspopup="dialog">
            <Icon name="eye" />
            <span className="min-w-0">
              <span className="block">{previewLabel ? "Change position preview" : "View as a position"}</span>
              {previewLabel && <span className="portal-account-preview-label">{previewLabel}</span>}
            </span>
          </button>
        )}
        <Link className="portal-account-action" href="/"><Icon name="out" />Public website</Link>
        {via !== "dev" && <div className="portal-account-signout"><SignOut via={via} /></div>}
      </div>
    </div>
  );
}

/** A direct link to the existing profile editor; without Team permission, show only identity
 * already granted by /me. Personal profile actions never bypass the server's route policy. */
export function AccountProfile({ me, onClose, onChange, canViewProfile, canEditProfile, canViewAccess = canViewProfile }: {
  me: Me;
  onClose: () => void;
  onChange: () => void;
  canViewProfile: boolean;
  canEditProfile: boolean;
  canViewAccess?: boolean;
}) {
  if (canViewProfile) {
    const person: Member = { ...me, active: 1, offboarded_at: null, college: null, level: null, graduation: null };
    const departments = [...new Set([...DEPARTMENTS, "Advisors", ...(me.department ? [me.department] : [])])];
    return <PersonSheet person={person} me={me} departments={departments} onChange={onChange} onClose={onClose} accountPermissions={{ edit: canEditProfile, access: canViewAccess }} />;
  }
  return (
    <Sheet label="My profile" onClose={onClose}>
      <div className="p-6 sm:p-10">
        <div className="flex items-center gap-4 pr-12">
          <Avatar name={me.name} department={me.department} photo={null} size={64} />
          <div className="min-w-0">
            <h2 className="break-words text-2xl font-semibold text-drexel-navy">{me.name}</h2>
            <p className="text-slate-600">{roleLabel(me)}</p>
          </div>
        </div>
        <dl className="mt-7 grid gap-4 rounded-2xl bg-slate-50 p-5">
          <div><dt className="text-sm text-slate-600">Signed-in email</dt><dd className="break-all font-medium">{me.email}</dd></div>
          {me.title && <div><dt className="text-sm text-slate-600">Position</dt><dd>{me.title}</dd></div>}
          {me.department && <div><dt className="text-sm text-slate-600">Department</dt><dd>{me.department}</dd></div>}
        </dl>
        <p className="mt-5 text-slate-600">Your account does not currently have access to the full profile. Contact a portal administrator for help.</p>
      </div>
    </Sheet>
  );
}
