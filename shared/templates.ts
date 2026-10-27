export type InviteEmail = {
  playerName: string;
  skateTitle: string;
  whenLabel: string;
  whenShort: string;
  rinkName: string;
  rinkAddress: string;
  teamLabel: string | null;
  jerseyColor: string | null;
  isTeamCaptain: boolean;
  paymentLines: string[];
  confirmUrl: string;
  unsubscribeUrl: string;
};

export type StatusEmail = {
  playerName: string;
  skateTitle: string;
  whenLabel: string;
  rinkName: string;
  rinkAddress: string;
  detail: string;
  actionLabel: string | null;
  actionUrl: string | null;
  unsubscribeUrl: string;
};

export type WeeklyEmail = {
  playerName: string;
  groupName: string;
  skates: Array<{
    title: string;
    whenLabel: string;
    rinkName: string;
    rinkAddress: string;
    confirmUrl: string | null;
  }>;
  unsubscribeUrl: string;
};

export type RenderedEmail = { subject: string; text: string; html: string };

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[char] ?? char;
  });
}

function shell(body: string, unsubscribeUrl: string): string {
  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#e7f4f8;font-family:Georgia, 'Iowan Old Style', serif;color:#071525;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#e7f4f8;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;">
        <tr><td style="background:#071525;padding:22px 28px;">
          <div style="font-family:Arial,sans-serif;letter-spacing:0.16em;font-size:13px;color:#7fd3e6;font-weight:700;">OPEN SKATE</div>
          <div style="font-family:Arial,sans-serif;color:#ffffff;font-size:12px;margin-top:4px;">East Greenwich pickup hockey</div>
        </td></tr>
        <tr><td style="padding:28px;">${body}</td></tr>
        <tr><td style="padding:0 28px 24px;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#5c6b78;">
          Don't want these emails? <a href="${esc(unsubscribeUrl)}" style="color:#0b6e86;">Unsubscribe</a>.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function button(label: string, url: string): string {
  return `<a href="${esc(url)}" style="display:inline-block;background:#d7263d;color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;font-weight:700;padding:12px 18px;border-radius:999px;">${esc(label)}</a>`;
}

export function renderSkateInvite(data: InviteEmail): RenderedEmail {
  const team = data.teamLabel ?? "Not assigned yet";
  const jersey = data.jerseyColor ?? "Not assigned yet";
  const captainLine = data.isTeamCaptain ? "You're the team captain." : null;
  const subject = `Confirm ${data.whenShort} — ${data.rinkName}`;
  const text = [
    `Hi ${data.playerName},`,
    ``,
    `You're on the list for ${data.skateTitle}.`,
    ``,
    `When: ${data.whenLabel}`,
    `Where: ${data.rinkName}`,
    data.rinkAddress,
    `Team: ${team}`,
    `Jersey: ${jersey}`,
    ...(captainLine ? [captainLine] : []),
    ...data.paymentLines,
    ``,
    `Confirm in or out (no account needed):`,
    data.confirmUrl,
    ``,
    `Unsubscribe: ${data.unsubscribeUrl}`,
  ].join("\n");
  const html = shell(
    `
    <p style="margin:0 0 8px;font-family:Arial,sans-serif;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#0b6e86;">Skate invite</p>
    <h1 style="margin:0 0 8px;font-size:28px;line-height:1.15;">Hi ${esc(data.playerName)},</h1>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.45;">You're on the list for <strong>${esc(data.skateTitle)}</strong>. Tap the link to say in or out. No account needed.</p>
    <p style="margin:0;font-size:22px;font-weight:700;">${esc(data.whenLabel)}</p>
    <p style="margin:6px 0 0;font-size:18px;">${esc(data.rinkName)}</p>
    <p style="margin:2px 0 18px;font-family:Arial,sans-serif;font-size:14px;color:#3d4d5c;">${esc(data.rinkAddress)}</p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
      <tr>
        <td style="background:#e7f4f8;border-radius:12px;padding:12px 16px;font-family:Arial,sans-serif;">
          <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#5c6b78;">Team</div>
          <div style="font-size:18px;font-weight:700;">${esc(team)}</div>
        </td>
        <td width="10"></td>
        <td style="background:#e7f4f8;border-radius:12px;padding:12px 16px;font-family:Arial,sans-serif;">
          <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#5c6b78;">Jersey</div>
          <div style="font-size:18px;font-weight:700;">${esc(jersey)}</div>
        </td>
      </tr>
    </table>
    ${captainLine ? `<p style="margin:-8px 0 18px;font-family:Arial,sans-serif;font-size:14px;font-weight:700;color:#0b6e86;">${esc(captainLine)}</p>` : ""}
    ${data.paymentLines.map((line) => `<p style="margin:0 0 6px;font-family:Arial,sans-serif;font-size:14px;line-height:1.45;">${esc(line)}</p>`).join("")}
    ${button("Confirm in or out", data.confirmUrl)}
    <p style="margin:14px 0 0;font-family:Arial,sans-serif;font-size:12px;color:#5c6b78;word-break:break-all;">${esc(data.confirmUrl)}</p>
    `,
    data.unsubscribeUrl,
  );
  return { subject, text, html };
}

export function renderStatusEmail(data: StatusEmail, subject: string): RenderedEmail {
  const text = [
    `Hi ${data.playerName},`,
    ``,
    data.detail,
    ``,
    `${data.skateTitle}`,
    `When: ${data.whenLabel}`,
    `Where: ${data.rinkName}`,
    data.rinkAddress,
    data.actionUrl ? `` : "",
    data.actionUrl ?? "",
    ``,
    `Unsubscribe: ${data.unsubscribeUrl}`,
  ]
    .filter((line) => line !== "")
    .join("\n");
  const action = data.actionLabel && data.actionUrl ? `<p style="margin:18px 0 0;">${button(data.actionLabel, data.actionUrl)}</p>` : "";
  const html = shell(
    `
    <h1 style="margin:0 0 8px;font-size:26px;">Hi ${esc(data.playerName)},</h1>
    <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${esc(data.detail)}</p>
    <p style="margin:0;font-size:18px;font-weight:700;">${esc(data.whenLabel)}</p>
    <p style="margin:4px 0 0;">${esc(data.rinkName)}</p>
    <p style="margin:2px 0 0;font-family:Arial,sans-serif;font-size:14px;color:#3d4d5c;">${esc(data.rinkAddress)}</p>
    ${action}
    `,
    data.unsubscribeUrl,
  );
  return { subject, text, html };
}

export function renderWeeklyReminder(data: WeeklyEmail): RenderedEmail {
  const subject = `This week with ${data.groupName}`;
  const lines = data.skates.flatMap((skate) => [
    skate.title,
    skate.whenLabel,
    `${skate.rinkName}, ${skate.rinkAddress}`,
    skate.confirmUrl ? `Confirm: ${skate.confirmUrl}` : "Your captain will send a confirm link if you're on the roster.",
    ``,
  ]);
  const text = [`Hi ${data.playerName},`, ``, `Upcoming ice for ${data.groupName}:`, ``, ...lines, `Unsubscribe: ${data.unsubscribeUrl}`].join("\n");
  const blocks = data.skates
    .map((skate) => {
      const link = skate.confirmUrl
        ? `<p style="margin:8px 0 0;">${button("Confirm in or out", skate.confirmUrl)}</p>`
        : `<p style="margin:8px 0 0;font-family:Arial,sans-serif;font-size:13px;color:#5c6b78;">Your captain will send a confirm link if you're on the roster.</p>`;
      return `<div style="border-top:1px solid #d5e2ea;padding:14px 0;">
        <div style="font-size:18px;font-weight:700;">${esc(skate.title)}</div>
        <div>${esc(skate.whenLabel)}</div>
        <div style="font-family:Arial,sans-serif;font-size:14px;color:#3d4d5c;">${esc(skate.rinkName)} · ${esc(skate.rinkAddress)}</div>
        ${link}
      </div>`;
    })
    .join("");
  const html = shell(
    `
    <p style="margin:0 0 8px;font-family:Arial,sans-serif;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#0b6e86;">Weekly reminder</p>
    <h1 style="margin:0 0 8px;font-size:26px;">Hi ${esc(data.playerName)},</h1>
    <p style="margin:0 0 8px;font-size:16px;">Here's the ice coming up for <strong>${esc(data.groupName)}</strong>.</p>
    ${blocks}
    `,
    data.unsubscribeUrl,
  );
  return { subject, text, html };
}
