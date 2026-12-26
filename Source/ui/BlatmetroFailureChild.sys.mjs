// SPDX-License-Identifier: MPL-2.0
// Respond only in Gecko's built-in top-level diagnostic documents.
export class BlatmetroFailureChild extends JSWindowActorChild {
  receiveMessage({ name }) {
    if (name !== "FailureCode" || !/^about:(?:certerror|neterror)\?/.test(this.document.documentURI))
      return null;
    const details = this.document.getFailedCertSecurityInfo?.();
    return details?.errorCodeString || this.docShell.failedChannel?.securityInfo?.errorCodeString || null;
  }
}
