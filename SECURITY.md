# Security Policy

## Supported versions

Security fixes are accepted for the latest version on the default `main` branch.

## Reporting a vulnerability

Do not disclose vulnerabilities, credentials, patient information, or exploit details in public issues or pull requests. Use GitHub's **Report a vulnerability** feature in the repository Security tab (private vulnerability reporting) where enabled. If that feature is unavailable, contact the repository owner through a private channel and include:
- affected version/commit;
- impact and conditions required;
- a minimal reproduction that contains no real patient data;
- suggested mitigation, if known.

Please allow the maintainer reasonable time to investigate and release a fix before public disclosure.

## Sensitive data

Never commit `.env`, credentials, private keys, production database exports, or real patient records. Rotate any credential that may have been exposed; removing it from the current branch does not remove it from Git history, forks, caches, or downloaded archives.
