// SPDX-License-Identifier: MPL-2.0
// Register one fixed, internal about: page per browser process. No web
// content, parameters or fragments are used to choose the privileged file.
export const settingsURL = "about:blatmetro";
const docURI = Services.io.newURI("chrome://blatmetro/content/settings.xhtml");
const registrar = Components.manager.QueryInterface(Ci.nsIComponentRegistrar);
const cid = Components.ID("{1b9531c3-9324-402f-aabc-85431beb10bb}");
const contract = "@mozilla.org/network/protocol/about;1?what=blatmetro";
const about = {
  QueryInterface: ChromeUtils.generateQI(["nsIAboutModule"]),
  getURIFlags() {
    return Ci.nsIAboutModule.ALLOW_SCRIPT | Ci.nsIAboutModule.IS_SECURE_CHROME_UI;
  },
  getChromeURI() {
    return docURI;
  },
  newChannel(uri, loadInfo) {
    const channel = Services.io.newChannelFromURIWithLoadInfo(docURI, loadInfo);
    channel.originalURI = uri;
    return channel;
  },
};
if (!registrar.isCIDRegistered(cid)) {
  registrar.registerFactory(cid, settingsURL, contract, {
    QueryInterface: ChromeUtils.generateQI(["nsIFactory"]),
    createInstance(iid) {
      return about.QueryInterface(iid);
    },
  });
}
