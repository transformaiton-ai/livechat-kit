// Last updated: 2026-12-07 14:05 — Live Chat kit: the one file that belongs to this website. The installer never overwrites it on updates.

/**
 * Site glue for the Live Chat kit. Everything else in this folder comes from the kit and is replaced on update;
 * change only this file.
 */
export const livechatConfig = {
  /** Where the admin section lives (the installer made a page here). */
  adminPath: "/admin/live-chat",

  /**
   * If this website already has its own admin sign-in, return true when the request comes from a signed-in admin,
   * so the owner isn't asked for a second password. Leave it returning false to use the kit's own password
   * (LIVECHAT_ADMIN_PASSWORD in the hosting settings).
   *
   * Example (a site whose admin cookie is checked by its own verifyAdmin function):
   *   isSiteAdmin: async (headers) => verifyAdmin(headers.get("cookie") ?? ""),
   */
  isSiteAdmin: async (headers: Headers): Promise<boolean> => {
    void headers;
    return false;
  },
};
