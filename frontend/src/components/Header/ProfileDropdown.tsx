"use client";

import { Avatar, Button, Divider, Dropdown } from "@kv-designsystem/react";
import { LeaveIcon } from "@navikt/aksel-icons";
import { useDictionary } from "@/components/I18nProvider";
import { bffPath } from "@/lib/basePath";
import { LOCATIONS, trackClick } from "@/posthog/posthog";

export function ProfileDropdown({
  userName,
  className,
  posthogClick,
}: {
  userName: string;
  className?: string;
  posthogClick: () => void;
}) {
  // profile/logout are short reusable UI words, similar in spirit to common.* added in PR 464
  const t = useDictionary().header;
  return (
    <>
      <Button
        variant="tertiary"
        className={className}
        popovertarget="profile-dropdown"
        onClick={posthogClick}
      >
        <Avatar aria-hidden data-size="xs" />
        {userName}
      </Button>
      <Dropdown id="profile-dropdown">
        <Dropdown.Heading>{t.profile}</Dropdown.Heading>
        <Dropdown.List>
          <Dropdown.Item>
            <Dropdown.Button
              onClick={() =>
                trackClick("personal-profile", LOCATIONS.HeaderDropdown)
              }
            >
              <Avatar aria-hidden data-size="xs" />
              {userName}
            </Dropdown.Button>
          </Dropdown.Item>
        </Dropdown.List>
        <Divider />
        <Dropdown.List>
          <Dropdown.Item>
            <form action={`${bffPath}/auth/logout`} method="post">
              <Dropdown.Button
                type="submit"
                data-color="danger"
                onClick={() => trackClick("logout", LOCATIONS.HeaderDropdown)}
              >
                <LeaveIcon aria-hidden />
                {t.logout}
              </Dropdown.Button>
            </form>
          </Dropdown.Item>
        </Dropdown.List>
      </Dropdown>
    </>
  );
}
