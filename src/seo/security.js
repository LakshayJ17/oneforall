// SEO and GEO copy for the Security tools. Checked against each tool's code.
export default {
  'file-encryption': {
    title: 'Encrypt File with Password: AES-256 File Encryption',
    desc: 'Encrypt any file with a password using AES-256-GCM, then decrypt it later. Batch files, any size, open format. Files never leave your device.',
    h1: 'Encrypt File with Password',
    intro: 'OneForAll Encrypt / Decrypt File is a free tool that locks any file with a password using AES-256-GCM, right in your browser. Drop in a file to encrypt it, or drop in an encrypted .ofaenc file to get the original back. Nothing is uploaded.',
    steps: [
      'Choose or drop one or more files; encrypted .ofaenc files are detected and marked for decryption.',
      'Type a password, or click Generate for a random one, and type it again in Confirm password.',
      'Click Encrypt / Decrypt and download the result, or a ZIP when there are several files.',
    ],
    about: [
      'The key is derived from your password with PBKDF2-HMAC-SHA256 at 600,000 iterations and a random salt, and the file is encrypted with AES-256-GCM in 1 MB chunks. Every chunk carries an authentication tag, so a wrong password or any change to the encrypted file is detected instead of producing garbage. The original file name is encrypted too, and the output is saved as name.ofaenc.',
      'Use it to protect a tax return, a scanned passport or a backup before you put it on a USB stick, in cloud storage or in an email. Any file type works, and large files are processed in pieces. The format is documented on the page, with a short Python example, so your files can be decrypted without this site.',
      'Encryption runs on your device with the browser\'s built-in Web Crypto. The file and password are not sent anywhere. There is no password reset: if you lose the password, nobody can open the file. The tool needs a secure (https) page, because browsers hide their cryptography on plain http.',
    ],
    faq: [
      ['How strong is the encryption?', 'Files are encrypted with AES-256-GCM, with the key derived by PBKDF2-HMAC-SHA256 at 600,000 iterations. The real limit is your password: a long, random one is very hard to guess, a short common one is not.'],
      ['Can I recover a file if I forget the password?', 'No. The password is not stored anywhere, so there is no reset or backdoor. Keep it in a password manager.'],
      ['Are my files uploaded to a server?', 'No. Encryption and decryption happen in your browser and the file never leaves your device.'],
      ['Can I decrypt the file without this website?', 'Yes. The OFAENC format is open and shown under "How it works & file format", including a Python snippet that uses the cryptography package.'],
    ],
  },

  'text-encryption': {
    title: 'Encrypt Text with Password: Send a Secret Message',
    desc: 'Encrypt a text message with a password using AES-256-GCM. Copy the result or share it as a link, then decrypt with the same password. Runs in your browser.',
    h1: 'Encrypt Text Online',
    intro: 'OneForAll Encrypt / Decrypt Text is a free browser tool that turns a message into password-protected ciphertext with AES-256-GCM. You can copy the encrypted block, download it, or share it as a link, and the person with the password decrypts it on the same page.',
    steps: [
      'Choose Encrypt, then type or paste the text you want to protect.',
      'Enter a password, or click Generate for a strong random one.',
      'Click Encrypt text, then copy the message, download it as .txt or copy the share link.',
      'To read a message, choose Decrypt, paste the block or link, enter the password and click Decrypt text.',
    ],
    about: [
      'The password is stretched with PBKDF2-HMAC-SHA256 (600,000 iterations, random salt) into a 256-bit key, and the text is sealed with AES-256-GCM. The result is shown as a block between BEGIN and END lines. Decryption fails with a clear message if the password is wrong or a single character was changed.',
      'Use it to send a Wi-Fi password, an account recovery code or a private note over chat or email without the text sitting there in the clear. The share link puts the ciphertext after the # sign, which browsers do not send to the server. Send the password through a different channel than the message.',
      'Everything runs on your device. The plain text and password are not uploaded or stored. Very long messages are too big for a link; send the encrypted text or the .txt file instead. A lost password cannot be recovered.',
    ],
    faq: [
      ['How do I send an encrypted message to someone?', 'Encrypt the text, copy the share link or the encrypted block, and send it. Tell them the password another way, for example by phone, and they open the link and click Decrypt text.'],
      ['Does the share link expose my message?', 'The link contains only ciphertext, placed after the # so it is not sent to the server. Without the password it cannot be read.'],
      ['What encryption does it use?', 'AES-256-GCM with a key derived from your password by PBKDF2-HMAC-SHA256 at 600,000 iterations and a random salt.'],
    ],
  },

  'password-strength': {
    title: 'Password Strength Checker: Time to Crack and Tips',
    desc: 'Check how strong a password is: score, estimated time to crack in 4 attack scenarios and the patterns found. Checked on your device, nothing is sent.',
    h1: 'Password Strength Checker',
    intro: 'OneForAll Password Strength Checker is a free tool that rates a password in your browser and estimates how long it would take to crack. It uses zxcvbn, which looks for dictionary words, names, dates, keyboard patterns and repeats. The password is never sent anywhere.',
    steps: [
      'Type or paste a password into the Password box.',
      'Read the score from Very weak to Very strong and the Time to crack table.',
      'Follow the tips under How to improve, or click New password and Test it to try a generated one.',
    ],
    about: [
      'The estimate comes from zxcvbn with English and common-password dictionaries, so a password like "P@ssw0rd2024" can score low even though it has every character type. You get a score from 0 to 4, the estimated number of guesses and bits, the patterns it found (word, date, keyboard row, sequence) and crack times for four cases: a rate-limited online attack, an unthrottled one, a stolen database with a slow hash such as bcrypt, and one with a fast hash such as MD5.',
      'The check runs entirely in your browser and the password is not stored or transmitted. That also means it cannot tell you whether a password has already leaked in a data breach: there is no breach lookup. A password that scores well here but was used on a breached site is still unsafe.',
      'Use it to test a password before you set it, or to show someone why their favorite pattern is weak. The generator below makes a 20-character random password with upper and lower case, digits and symbols.',
    ],
    faq: [
      ['Is it safe to type my real password here?', 'The check runs locally in your browser and the password is not sent, saved or logged. If you prefer, test a password with the same structure instead of the real one.'],
      ['Does this check if my password was in a data breach?', 'No. It only estimates how guessable the password is. It makes no breach or Have I Been Pwned lookup, so a leaked password can still score as strong.'],
      ['How is the time to crack calculated?', 'zxcvbn estimates how many guesses an attacker would need, then divides by an attack speed: 100 per hour online with rate limiting, 10 per second without, 10,000 per second for a slow hash and 10 billion per second for a fast hash.'],
      ['What makes a password strong?', 'Length and randomness. Use at least 12 characters, avoid words, names, dates and keyboard patterns, and use a different password for every account.'],
    ],
  },

  'totp-generator': {
    title: '2FA Code Generator: TOTP Authenticator in Your Browser',
    desc: 'Generate 2FA codes (TOTP and HOTP) from a secret key or an otpauth QR code. SHA-1, SHA-256, SHA-512, 6 or 8 digits. Computed on your device.',
    h1: '2FA / TOTP Code Generator',
    intro: 'OneForAll 2FA / TOTP Code Generator is a free browser tool that computes the same one-time codes as an authenticator app, from a Base32 secret key or a 2FA setup QR code. It follows RFC 6238 (TOTP) and RFC 4226 (HOTP) and runs on your device.',
    steps: [
      'Paste the setup key or an otpauth:// link into Secret key, or click Read from QR image.',
      'Check Type, Algorithm, Digits and Period if the site uses non-default settings.',
      'Click Copy code to copy the current code; the next code and the seconds left are shown.',
    ],
    about: [
      'Codes are computed from the secret and the current time, with SHA-1 (the usual default), SHA-256 or SHA-512, 6 or 8 digits, and a period from 5 to 300 seconds. Counter-based HOTP codes are supported too. A QR image from a site\'s 2FA setup screen is read locally. Google Authenticator export QR codes use a private multi-account format and are not supported.',
      'Developers use it to test a TOTP login flow, and the Generate secret button creates a random 160-bit secret with a QR code that authenticator apps can scan. It can also help when you need a code on a computer and have the setup key at hand.',
      'Your device clock must be correct, or the codes will not match. The secret is forgotten when you leave the page unless you tick Remember on this device, which stores it unencrypted in this browser. Anyone with the secret can produce your codes, so keep it as private as a password.',
    ],
    faq: [
      ['Why does my 2FA code not work?', 'The most common cause is a wrong clock on your device. Also check that the algorithm, digits and period match what the site uses; most use SHA-1, 6 digits and 30 seconds.'],
      ['Is my secret key sent anywhere?', 'No. Codes are calculated in your browser. The secret is only saved if you tick Remember on this device, and then only in this browser\'s local storage.'],
      ['Can I scan a QR code from Google Authenticator export?', 'No. Export codes (otpauth-migration) hold several accounts in a private format. Use the QR code or setup key the website showed when you turned on 2FA.'],
    ],
  },

  'hmac-generator': {
    title: 'HMAC Generator: SHA-256 Signatures for Text or Files',
    desc: 'Compute HMAC-SHA256, SHA-1, SHA-384 or SHA-512 for text or any file, as hex or Base64, and verify a webhook signature. Key stays on your device.',
    h1: 'HMAC Generator Online',
    intro: 'OneForAll HMAC Generator is a free browser tool that computes HMAC signatures with SHA-1, SHA-256, SHA-384 or SHA-512 for a message or a whole file. Paste an expected signature to check whether it matches. The key and data stay on your device.',
    steps: [
      'Choose Text or File, then type the message or pick the file to sign.',
      'Enter the Secret key and set Key format to Text (UTF-8), Hex or Base64.',
      'Pick the Algorithm and the Output format (Hex or Base64), then copy the HMAC.',
      'Paste a signature into Verify to see whether it matches.',
    ],
    about: [
      'HMAC proves a message came from someone who knows the shared secret and was not changed. A common use is checking webhook signatures from services such as GitHub or Stripe, or building signed API requests. The Verify box accepts hex or Base64 and ignores a "sha256=" prefix, so you can paste a header value directly.',
      'Text is signed as UTF-8 exactly as typed, including line breaks and trailing spaces, which is the usual reason two signatures differ. Files of any size are read in 4 MB pieces, so large downloads can be signed without loading them into memory at once.',
      'The HMAC is computed in your browser and updates as you type, so you can change the algorithm or output format and see the result at once. Nothing is uploaded, which matters because the secret key is often a production credential. Use a test key when you share screenshots or examples with others.',
    ],
    faq: [
      ['How do I verify a webhook signature?', 'Paste the raw request body as the message, enter the webhook secret, pick the algorithm the service uses (often SHA-256), and paste the signature header into Verify. It shows Match or No match.'],
      ['Why is my HMAC different from my code?', 'Usually the message is not byte-for-byte identical (extra newline, re-formatted JSON) or the key is in a different format. Check Key format: Text, Hex or Base64.'],
      ['Can I compute the HMAC of a file?', 'Yes. Switch Input to File and choose any file; it is processed in chunks on your device.'],
    ],
  },

  'email-header-analyzer': {
    title: 'Email Header Analyzer: Trace Route, SPF, DKIM, DMARC',
    desc: 'Paste raw email headers or open an .eml file to trace the route, see SPF, DKIM and DMARC results and spot phishing signs. No upload, no DNS lookups.',
    h1: 'Email Header Analyzer',
    intro: 'OneForAll Email Header Analyzer is a free tool that reads raw email headers in your browser and shows the route the message took, the SPF, DKIM, DMARC and ARC results recorded by the mail servers, and warning signs of spoofing or phishing.',
    steps: [
      'Copy the full headers from your mail app (in Gmail: Show original) or click Open .eml.',
      'Paste them into the Headers box; the report updates as you paste.',
      'Read the Verdict, Authentication and Route sections, and filter All headers to find a specific line.',
    ],
    about: [
      'The Route section lists each Received hop, oldest first, with the servers, IP addresses, TLS use and the delay between hops, so you can see where an email was slow or where it really came from. The Authentication section explains the SPF, DKIM, DMARC and ARC verdicts, and a table lists each DKIM signature with its domain and selector.',
      'Use it to check a suspicious email: mismatched From and Reply-To addresses, failed DMARC or an unexpected sending server are flagged in the Verdict. IT staff can also use it to find delivery delays. Only hops added by servers you trust, usually your own provider\'s, are reliable; earlier ones can be forged.',
      'Headers are parsed on your device. Nothing is uploaded and no DNS lookups are made: the tool reports what the receiving server recorded, it does not repeat the checks. Outlook .msg files are not supported; copy the Internet headers from Outlook instead.',
    ],
    faq: [
      ['How do I find the full email headers?', 'In Gmail open the message menu and choose Show original. In Outlook open the message, then File, Properties, Internet headers. Copy everything and paste it here.'],
      ['Does it check SPF and DKIM itself?', 'No. It reads the results that the receiving mail server wrote into the Authentication-Results headers. It makes no DNS requests.'],
      ['Can it tell if an email is phishing?', 'It flags common warning signs such as failed authentication and a Reply-To that differs from From, but it cannot prove an email is safe. Treat its verdict as one input.'],
    ],
  },

  'bcrypt-generator': {
    title: 'Bcrypt Generator and Checker: Hash and Verify Passwords',
    desc: 'Hash a password with bcrypt, PBKDF2 or scrypt and verify a password against an existing hash. Adjustable cost and iterations. Runs in your browser.',
    h1: 'Bcrypt Hash Generator & Verifier',
    intro: 'OneForAll Bcrypt Hash Generator & Verifier is a free browser tool that creates password hashes with bcrypt, PBKDF2 or scrypt and checks whether a password matches an existing hash. It is handy for seeding test users, resetting a local admin password or debugging a login.',
    steps: [
      'Choose Create hash, pick bcrypt, PBKDF2 or scrypt, and type the password.',
      'Set the cost factor, iterations or scrypt parameters, then click Generate hash.',
      'To check a hash, choose Verify password, paste the hash, enter the password and click Verify.',
    ],
    about: [
      'bcrypt hashes use a cost factor from 4 to 15 and produce the standard 60-character $2b$ string. PBKDF2 uses SHA-256 or SHA-512 with 1,000 to 10,000,000 iterations (600,000 by default) and outputs the Django format pbkdf2_sha256$iterations$salt$hash. scrypt offers N from 2^14 to 2^18 with block size and parallelism, output as a PHC $scrypt$ string.',
      'Verify mode detects the format and accepts bcrypt ($2a$, $2b$, $2y$), Django-style PBKDF2 and PHC scrypt hashes. A new random salt is used each time, so the same password gives a different hash on every run; that is expected. bcrypt only uses the first 72 bytes of a password, and the tool warns when that happens.',
      'Hashing runs on your device, and the time it took is shown so you can tune the cost for your server: aim for a value that takes a noticeable fraction of a second. scrypt settings that would need more than 1.5 GB of memory are refused. Passwords and hashes are not sent anywhere.',
    ],
    faq: [
      ['Why do I get a different bcrypt hash each time?', 'Each hash uses a new random salt, which is stored inside the hash. Verification still works because the salt is read back from the hash.'],
      ['What bcrypt cost factor should I use?', 'A cost of 10 to 12 is typical for web apps. Each step doubles the work, so pick the highest value that keeps logins fast on your server.'],
      ['Can I decrypt a bcrypt hash?', 'No. bcrypt is a one-way hash. You can only check whether a given password produces the same hash, which is what Verify password does.'],
    ],
  },

  'key-generator': {
    title: 'SSH Key Generator: RSA, ECDSA and Ed25519 Key Pairs',
    desc: 'Generate Ed25519, RSA (2048 to 4096) or ECDSA key pairs in PEM, OpenSSH and JWK formats, with optional passphrase. Keys are created on your device.',
    h1: 'RSA / EC Key Pair Generator',
    intro: 'OneForAll RSA / EC Key Pair Generator is a free browser tool that creates Ed25519, RSA and ECDSA key pairs and exports them as PEM, OpenSSH and JWK. Keys come from your browser\'s built-in cryptography and secure random generator, and they are never uploaded.',
    steps: [
      'Choose a Key type: Ed25519, RSA 2048, 3072 or 4096, or ECDSA P-256 or P-384.',
      'Optionally add an SSH comment such as you@laptop and a passphrase for the private key.',
      'Click Generate key pair, then copy each key or click Download all (.zip).',
    ],
    about: [
      'Each run gives you the private key as PKCS#8 PEM, the public key as SPKI PEM, an SSH public key line for authorized_keys, GitHub or GitLab, an OpenSSH private key, both keys as JWK, and the SHA256 fingerprint that ssh-keygen shows. Ed25519 is a good default for SSH; RSA 2048 or larger is the most widely compatible.',
      'With a passphrase, the private key is saved as encrypted PKCS#8 (PBKDF2-SHA256 and AES-256-CBC). The OpenSSH private key and private JWK are then left out, because those formats would hold the key without your passphrase. For a protected Ed25519 SSH key, generate without a passphrase and run ssh-keygen -p afterwards.',
      'Generation uses Web Crypto in your browser; large RSA keys can take a few seconds. Keys are not uploaded or stored, so download them before you leave the page and keep the private key secret.',
    ],
    faq: [
      ['How do I create an SSH key for GitHub?', 'Choose Ed25519, click Generate key pair, save the OpenSSH private key as ~/.ssh/id_ed25519, and paste the SSH public key line into GitHub under Settings, SSH and GPG keys.'],
      ['Is it safe to generate keys in a browser?', 'Keys are made with the browser\'s Web Crypto API and its secure random generator, on your device. Nothing is sent to a server. For keys that guard very high-value systems, many teams still prefer to generate them offline with ssh-keygen or OpenSSL.'],
      ['Which key type should I choose?', 'Ed25519 for SSH, since it is short and fast. Choose RSA 2048 or larger for older systems that do not support Ed25519, and ECDSA P-256 where a standard requires NIST curves.'],
    ],
  },

  'certificate-decoder': {
    title: 'SSL Certificate Decoder: Read X.509 and CSR Details',
    desc: 'Decode SSL/TLS certificates and CSRs from PEM or DER: subject, issuer, expiry date, SANs, key, extensions and SHA-256 fingerprint. Decoded on your device.',
    h1: 'SSL Certificate & CSR Decoder',
    intro: 'OneForAll SSL Certificate & CSR Decoder is a free browser tool that shows what is inside an X.509 certificate, a certificate chain or a certificate signing request. Paste PEM text or open a .crt, .cer, .pem, .der or .csr file to see the details.',
    steps: [
      'Paste one or more PEM blocks, or open a certificate or CSR file.',
      'Click Decode.',
      'Check the status, validity dates, alternative names and fingerprints, then click Copy details if you need them.',
    ],
    about: [
      'For a certificate you get the subject, issuer (marked when self-signed), validity dates with days left, subject alternative names, public key type and size, signature algorithm, serial number, key usage, extended key usage, whether it is a CA, SHA-256 and SHA-1 fingerprints and a table of every extension. Certificates expiring within 30 days or already expired are flagged, and weak signatures such as SHA-1 are warned about.',
      'For a CSR it shows the requested subject, names and key, and checks that the request is signed by its own key. Paste a whole chain and each certificate gets its own card. If you paste a private key by mistake, it is refused and not decoded.',
      'Decoding runs on your device. The tool reads what the certificate says; it does not check revocation or whether browsers would trust the issuer, so use it alongside a live server test.',
    ],
    faq: [
      ['How do I check when my SSL certificate expires?', 'Paste the certificate PEM or open the .crt file and click Decode. The Valid until date and the days left are shown at the top.'],
      ['Can I decode a CSR before sending it to a certificate authority?', 'Yes. Paste the CSR to confirm the common name, alternative names and key size, and to check that its signature is valid.'],
      ['Does it check if the certificate is trusted or revoked?', 'No. It decodes the certificate contents only. It does not contact the CA, check revocation lists or build a trust path.'],
    ],
  },

  'csr-generator': {
    title: 'CSR Generator and Self-Signed Certificate Maker',
    desc: 'Create a certificate signing request or a self-signed SSL certificate with a new RSA or ECDSA key, SANs and validity. The key is generated in your browser.',
    h1: 'CSR & Self-Signed Certificate Generator',
    intro: 'OneForAll CSR & Self-Signed Certificate Generator is a free browser tool that creates a new private key together with either a certificate signing request (CSR) for a certificate authority or a self-signed certificate for testing and internal use. The key is generated on your device.',
    steps: [
      'Under Create, choose Signing request (CSR) or Self-signed certificate.',
      'Fill in the Common name and any other subject fields, and list extra host names or IPs under Alternative names (SAN).',
      'Pick the Key type, and for a certificate set Valid for (days), then click Generate.',
      'Copy or download the CSR or certificate and the private key, or click Download both (.zip).',
    ],
    about: [
      'Keys can be RSA 2048, 3072 or 4096, or ECDSA P-256 or P-384, signed with SHA-256 (SHA-384 for P-384). The subject can include organization, department, city, state, a two-letter country code and email. Alternative names accept host names, wildcards, IP addresses and emails, and the common name is added as a SAN automatically because modern clients ignore the CN.',
      'Self-signed certificates can be valid from 1 to 9,125 days and can be marked as a certificate authority to sign other certificates, which is useful for a home lab or local HTTPS development. Browsers warn about a self-signed certificate until you add it to the trusted store, and public TLS certificates longer than 398 days are rejected.',
      'The private key is created with Web Crypto and is not uploaded. You can protect it with an optional passphrase. Keep it safe: you need it to install the certificate and it cannot be recreated.',
    ],
    faq: [
      ['How do I generate a CSR for an SSL certificate?', 'Choose Signing request (CSR), enter your domain as the Common name, add any other names under Alternative names, pick RSA 2048 and click Generate. Send the CSR to your CA and keep the .key file.'],
      ['Can I make a self-signed certificate for localhost?', 'Yes. Choose Self-signed certificate, enter localhost as the Common name and add 127.0.0.1 under Alternative names. Then trust the certificate on your device to avoid browser warnings.'],
      ['Is my private key sent anywhere?', 'No. The key pair is generated in your browser and is only saved when you download it.'],
    ],
  },

  steganography: {
    title: 'Hide Text in Image: Steganography Encoder and Decoder',
    desc: 'Hide a secret message or a small file inside a PNG image, optionally with an AES-256 password, and reveal it again. Images are processed in your browser.',
    h1: 'Steganography: Hide Text in Image',
    intro: 'OneForAll Steganography is a free browser tool that hides a text message or a small file inside the pixels of an image and reveals it again later. The picture looks the same, the result is saved as PNG, and you can protect the hidden data with a password.',
    steps: [
      'Choose Hide a message and pick a cover image (PNG, JPG, WebP and others work).',
      'Type the secret message, or switch Hide to A file and choose a small file.',
      'Add a password (recommended) and click Hide in image, then download the PNG.',
      'To read it, choose Reveal a message, open the PNG and enter the password if one was used.',
    ],
    about: [
      'The tool writes your data into the lowest bit of the red, green and blue values of each fully opaque pixel (LSB steganography), which changes colors too little to see. A meter shows how much the image can hold. Double capacity uses 2 bits per color for twice the space, but the changes become easier to detect. Images over 40 megapixels are refused.',
      'The hidden data only survives in the exact PNG file. Messaging apps and social networks re-compress photos, and converting to JPEG, resizing or editing destroys it, so send the PNG as a file or document. Without a password, anyone who suspects a hidden message can read it with this tool; with one, it is encrypted with AES-256-GCM first.',
      'LSB hiding keeps a message out of casual view, but statistical analysis can reveal that an image was altered, so treat it as concealment and rely on the password for secrecy. Before saving, the tool reads the message back from the new PNG to check it. Everything runs on your device and no images are uploaded.',
    ],
    faq: [
      ['Why can\'t I find my hidden message after sending the image?', 'The image was probably re-compressed. WhatsApp, social networks and JPEG conversion destroy hidden data. Send the original PNG as a file attachment instead.'],
      ['How much text can I hide in an image?', 'About 3 bits per opaque pixel in normal mode, so a 1000 by 1000 pixel image holds roughly 370 KB. The capacity meter shows the exact amount for your image.'],
      ['Can someone detect the hidden message?', 'It is invisible to the eye, but forensic tools can detect LSB changes. Use a password so that, even if found, the content cannot be read.'],
    ],
  },

  'office-metadata-remover': {
    title: 'Remove Metadata from Word, Excel, PowerPoint and PDF',
    desc: 'Remove author, company, comments, dates and hidden data from DOCX, XLSX, PPTX and PDF files, with a report of what was found. Files stay on your device.',
    h1: 'Remove Document Metadata',
    intro: 'OneForAll Remove Document Metadata is a free browser tool that strips author names, company, comments, dates and other hidden information from Word, Excel, PowerPoint and PDF files before you share them. It shows a report of everything it found and removed.',
    steps: [
      'Choose or drop DOCX, XLSX, PPTX or PDF files.',
      'Decide whether to delete Word comments, remove created and modified dates, and clean camera data from pictures.',
      'Click Remove metadata and download the cleaned files, which end in -clean.',
    ],
    about: [
      'From Office files it always removes author, last modified by, company, manager, title, subject, keywords, template, total editing time, custom properties, the preview thumbnail and Word editing-session IDs. Author names on comments and tracked changes are replaced. Optional switches delete Word comments, remove dates and strip EXIF and GPS data from photos embedded in the document. Macro-enabled DOCM, XLSM and PPTM files are accepted too.',
      'For PDFs it removes the document information (title, author, creator, producer, dates), XMP metadata packets and editor-private data. Text, annotations and form fields on the pages are not changed, so use a redaction tool for visible content. Tracked changes in Word stay in the document without names; accept or reject them in Word first to remove them.',
      'Use it before you email a contract, submit a report or publish a document online, so that names, company details and review comments do not travel with it. Files are cleaned on your device and never uploaded. Password-protected PDFs and old .doc, .xls and .ppt files are not supported; save those in the new format first.',
    ],
    faq: [
      ['How do I remove the author name from a Word document?', 'Drop the .docx file here and click Remove metadata. The author, last modified by and company fields are removed, and names on comments and tracked changes are replaced.'],
      ['Does it remove metadata from PDF files?', 'Yes. It removes the document information dictionary and XMP metadata. It does not change the visible text or annotations on the pages.'],
      ['Are my documents uploaded?', 'No. Cleaning happens in your browser and the files never leave your device.'],
    ],
  },

  'secret-splitter': {
    title: 'Shamir Secret Sharing: Split a Password into Shares',
    desc: 'Split a password, seed phrase or key into 2 to 255 shares so any chosen number can restore it. Shamir secret sharing with QR codes, made on your device.',
    h1: 'Shamir Secret Sharing Tool',
    intro: 'OneForAll Secret Sharing is a free browser tool that splits a secret, such as a password, recovery phrase or private key, into several shares using Shamir\'s secret sharing. Any chosen number of shares restores it, and fewer reveal nothing about the secret except its length.',
    steps: [
      'Choose Split a secret and type or paste the secret.',
      'Set Number of shares and Shares needed to restore, then click Split secret.',
      'Copy, download or print each share and give them to different people or places.',
      'To recover, choose Restore a secret, paste the shares or click Add from QR image, then click Restore secret.',
    ],
    about: [
      'Splitting uses Shamir\'s scheme over GF(256) from an audited open-source library. You can make 2 to 255 shares with a threshold of 2 or more, for example 5 shares where any 3 are enough. The secret can be up to 8,192 bytes of text; for a large file, encrypt the file and split its password instead.',
      'Each share is a line of text that starts with OFASS1 and ends with a check code, so typing mistakes are caught. Shorter shares also get a QR code. Before showing the shares, the tool restores the secret from them to prove they work.',
      'Typical uses are a crypto wallet seed phrase, a password manager master password for a family emergency kit, or company keys that should need several people. Everything runs on your device and nothing is stored.',
    ],
    faq: [
      ['What happens if I lose some shares?', 'You can still restore the secret as long as you have the threshold number of shares, for example any 3 of 5.'],
      ['Can someone learn my secret from one share?', 'No. With fewer shares than the threshold, nothing about the secret can be learned except its length.'],
      ['Is this compatible with other Shamir tools?', 'No. Shares use this tool\'s own text format with a set ID and check code, so restore them here.'],
    ],
  },
};
