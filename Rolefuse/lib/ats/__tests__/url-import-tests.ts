import assert from "node:assert/strict";
import {
  detectFileSignature,
  isPrivateOrReservedIp,
  resolveGoogleDriveDownloadUrl,
  validateLinkedInProfileUrl,
  validateSafeHttpsUrl,
} from "../../validation/safe-url";

export function runUrlImportTests() {
  // 1. HTTPS & SSRF checks
  assert.equal(validateSafeHttpsUrl("http://example.com/resume.pdf").valid, false, "HTTP must be rejected");
  assert.equal(validateSafeHttpsUrl("javascript:alert(1)").valid, false, "javascript: must be rejected");
  assert.equal(validateSafeHttpsUrl("file:///etc/passwd").valid, false, "file: must be rejected");
  assert.equal(validateSafeHttpsUrl("https://localhost/resume.pdf").valid, false, "localhost must be blocked");
  assert.equal(validateSafeHttpsUrl("https://127.0.0.1/resume.pdf").valid, false, "127.0.0.1 must be blocked");
  assert.equal(validateSafeHttpsUrl("https://169.254.169.254/latest/meta-data/").valid, false, "cloud metadata must be blocked");
  assert.equal(validateSafeHttpsUrl("https://10.0.0.5/resume.pdf").valid, false, "10.x private IP must be blocked");
  assert.equal(validateSafeHttpsUrl("https://192.168.1.10/resume.pdf").valid, false, "192.168.x private IP must be blocked");
  assert.equal(validateSafeHttpsUrl("https://172.16.0.1/resume.pdf").valid, false, "172.16.x private IP must be blocked");
  assert.equal(validateSafeHttpsUrl("https://[::1]/resume.pdf").valid, false, "IPv6 loopback must be blocked");
  assert.equal(validateSafeHttpsUrl("https://example.com:8080/resume.pdf").valid, false, "non-443 port must be blocked");
  assert.equal(validateSafeHttpsUrl("https://example.com/resume.pdf").valid, true, "public HTTPS URL must be allowed");
  assert.equal(isPrivateOrReservedIp("8.8.8.8"), false, "public IP must be allowed");
  assert.equal(isPrivateOrReservedIp("169.254.169.254"), true, "metadata IP must be blocked");

  // 2. LinkedIn URL detection & normalization
  const li1 = validateLinkedInProfileUrl("https://www.linkedin.com/in/john-doe/?trk=public");
  assert.equal(li1.isLinkedIn, true);
  assert.equal(li1.validProfile, true);
  assert.equal(li1.normalizedUrl, "https://www.linkedin.com/in/john-doe");

  const li2 = validateLinkedInProfileUrl("linkedin.com/in/jane_smith-123");
  assert.equal(li2.validProfile, true);
  assert.equal(li2.normalizedUrl, "https://www.linkedin.com/in/jane_smith-123");

  const liBadPath = validateLinkedInProfileUrl("https://www.linkedin.com/company/google");
  assert.equal(liBadPath.isLinkedIn, true);
  assert.equal(liBadPath.validProfile, false);

  const liFake = validateLinkedInProfileUrl("https://notlinkedin.com/in/john-doe");
  assert.equal(liFake.isLinkedIn, false);
  assert.equal(liFake.validProfile, false);

  // 3. Google Drive / Docs conversion
  const driveShare = resolveGoogleDriveDownloadUrl(new URL("https://drive.google.com/file/d/1AbCdEfGhIjKl/view?usp=sharing"));
  assert.equal(driveShare?.downloadUrl, "https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKl");

  const driveOpen = resolveGoogleDriveDownloadUrl(new URL("https://drive.google.com/open?id=9ZyXwVu"));
  assert.equal(driveOpen?.downloadUrl, "https://drive.google.com/uc?export=download&id=9ZyXwVu");

  const gdoc = resolveGoogleDriveDownloadUrl(new URL("https://docs.google.com/document/d/DOCID123/edit"));
  assert.equal(gdoc?.downloadUrl, "https://docs.google.com/document/d/DOCID123/export?format=docx");

  // 4. File signature checks
  assert.equal(detectFileSignature(Buffer.from("%PDF-1.7\n...")), "pdf");
  assert.equal(detectFileSignature(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])), "docx");
  assert.equal(detectFileSignature(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])), "doc");
  assert.equal(detectFileSignature(Buffer.from("<!DOCTYPE html><html><body>Login</body></html>"), "text/html"), "html");
  assert.equal(detectFileSignature(Buffer.from("random binary data")), "unknown");

  return {
    ssrfChecksPassed: true,
    linkedinUrlChecksPassed: true,
    driveResolutionChecksPassed: true,
    fileSignatureChecksPassed: true,
    status: "ALL_URL_IMPORT_TESTS_PASSED",
  };
}
