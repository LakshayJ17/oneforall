// HTTP status codes (RFC 9110 and related RFCs). Pure data, no DOM.
// Each entry: [code, name, meaning, when to use, notes (caching, retries), spec]

export const CATEGORIES = [
  ['1', '1xx Informational', 'The request was received and processing continues.'],
  ['2', '2xx Success', 'The request was received, understood and accepted.'],
  ['3', '3xx Redirection', 'The client must take another step, usually follow a new URL.'],
  ['4', '4xx Client error', 'The request is wrong or cannot be fulfilled as sent. Fix it before retrying.'],
  ['5', '5xx Server error', 'The server failed to handle a valid request. Retrying later may work.'],
];

const RAW = [
  [100, 'Continue', 'The server got the request headers and the client should send the body.', 'Reply to a request with "Expect: 100-continue" before a large upload, so the client does not send a body that would be rejected.', '', 'RFC 9110'],
  [101, 'Switching Protocols', 'The server agrees to switch to the protocol the client asked for in the Upgrade header.', 'Accepting a WebSocket handshake (Upgrade: websocket) or an h2c upgrade.', '', 'RFC 9110'],
  [102, 'Processing', 'The server accepted the request but has not finished yet (WebDAV).', 'Rarely used today; deprecated in practice. Prefer 202 with a status URL.', '', 'RFC 2518'],
  [103, 'Early Hints', 'Preliminary headers sent before the final response, mostly Link headers for preload or preconnect.', 'Let the browser start loading CSS, fonts or scripts while the server is still building the page.', 'Supported by Chrome, Edge, Firefox and Safari for preconnect/preload hints.', 'RFC 8297'],
  [200, 'OK', 'The request succeeded. The body holds the result.', 'Normal successful GET, or a POST/PUT that returns content.', 'Cacheable by default (heuristically, if no Cache-Control or Expires).', 'RFC 9110'],
  [201, 'Created', 'The request succeeded and created a new resource.', 'After POST creates an item. Send a Location header with the new URL.', '', 'RFC 9110'],
  [202, 'Accepted', 'The request was accepted for processing, but it is not done yet.', 'Queued or asynchronous jobs. Return a URL where the client can check progress.', 'Does not mean the job will succeed.', 'RFC 9110'],
  [203, 'Non-Authoritative Information', 'A transforming proxy changed the response from the origin server.', 'Proxies that modify content. Almost never sent by applications.', 'Cacheable by default.', 'RFC 9110'],
  [204, 'No Content', 'The request succeeded and there is no body.', 'DELETE, or a PUT/PATCH that does not return the updated resource; also form saves that keep the user on the page.', 'Cacheable by default. Must not include a body.', 'RFC 9110'],
  [205, 'Reset Content', 'The request succeeded; the client should reset the form or view that sent it.', 'Data entry screens that should clear after submit. Rare.', '', 'RFC 9110'],
  [206, 'Partial Content', 'The server returns only the byte range the client asked for.', 'Answering a Range request: resumable downloads, video and audio seeking.', 'Cacheable by default. Comes with Content-Range.', 'RFC 9110'],
  [207, 'Multi-Status', 'The body (XML) holds separate status codes for several resources (WebDAV).', 'WebDAV PROPFIND and batch operations where parts can succeed or fail independently.', '', 'RFC 4918'],
  [208, 'Already Reported', 'Members of a WebDAV binding were already listed earlier in this multi-status response.', 'Inside a 207 body, to avoid listing the same resource twice.', '', 'RFC 5842'],
  [226, 'IM Used', 'The server applied instance manipulations (such as a delta) to the resource.', 'Delta encoding in HTTP (A-IM header). Very rare.', '', 'RFC 3229'],
  [300, 'Multiple Choices', 'Several representations are available and the client should choose one.', 'Rare in practice; servers usually pick one with content negotiation.', 'Cacheable by default.', 'RFC 9110'],
  [301, 'Moved Permanently', 'The resource has a new permanent URL, given in Location.', 'Permanent redirects for GET pages, such as http to https or an old slug to a new one. Search engines move ranking to the new URL.', 'Cacheable by default. Browsers may change POST to GET when following it; use 308 to keep the method.', 'RFC 9110'],
  [302, 'Found', 'The resource is temporarily at another URL, given in Location.', 'Temporary redirects, such as after login. The original URL stays the canonical one.', 'Not cacheable unless headers say so. Browsers may change POST to GET; use 307 to keep the method.', 'RFC 9110'],
  [303, 'See Other', 'Look at another URL with GET for the result.', 'Post/Redirect/Get: after a form POST, send the user to a result page so a refresh does not resubmit.', 'The follow-up request is always GET.', 'RFC 9110'],
  [304, 'Not Modified', 'The cached copy is still valid; there is no body.', 'Answering a conditional GET (If-None-Match with an ETag, or If-Modified-Since) when nothing changed.', 'Saves bandwidth: the client reuses its cache.', 'RFC 9110'],
  [305, 'Use Proxy', 'Deprecated. Asked the client to use a proxy.', 'Do not use: browsers ignore it for security reasons.', '', 'RFC 9110'],
  [307, 'Temporary Redirect', 'Temporary redirect that keeps the method and body.', 'Temporarily send a POST or PUT to another URL without turning it into GET. Also what browsers show for HSTS upgrades.', '', 'RFC 9110'],
  [308, 'Permanent Redirect', 'Permanent redirect that keeps the method and body.', 'Moving an API endpoint permanently, or any permanent redirect where POST must stay POST.', 'Cacheable by default.', 'RFC 9110'],
  [400, 'Bad Request', 'The server cannot process the request because it is malformed.', 'Invalid JSON, missing required fields, bad query parameters. Say what is wrong in the body.', 'Do not retry without changing the request.', 'RFC 9110'],
  [401, 'Unauthorized', 'Authentication is missing or invalid.', 'No token, an expired token or wrong credentials. Must include a WWW-Authenticate header.', 'Retry after logging in or refreshing the token. Despite the name it means "unauthenticated".', 'RFC 9110'],
  [402, 'Payment Required', 'Reserved for future use; some APIs use it when payment or a paid plan is needed.', 'Billing problems or exhausted paid quotas in SaaS APIs (non-standard meaning).', '', 'RFC 9110'],
  [403, 'Forbidden', 'The server understood who you are but refuses the action.', 'A logged-in user without permission, or blocked IPs. Logging in again will not help.', 'Some sites use 404 instead to hide that the resource exists.', 'RFC 9110'],
  [404, 'Not Found', 'There is nothing at this URL.', 'Unknown routes, deleted items, or hiding resources the user may not see.', 'Cacheable by default. Use 410 if it is gone for good.', 'RFC 9110'],
  [405, 'Method Not Allowed', 'The URL exists but does not support this method.', 'POST to a read-only resource, DELETE where deletion is not offered. Must include an Allow header.', 'Cacheable by default.', 'RFC 9110'],
  [406, 'Not Acceptable', 'The server cannot produce a format the client listed in Accept headers.', 'Strict content negotiation, such as Accept: application/xml on a JSON-only API. Most servers send a default instead.', '', 'RFC 9110'],
  [407, 'Proxy Authentication Required', 'Like 401, but the proxy wants credentials.', 'Corporate proxies. Comes with Proxy-Authenticate.', '', 'RFC 9110'],
  [408, 'Request Timeout', 'The server gave up waiting for the client to finish sending the request.', 'Idle or very slow connections. The server usually closes the connection.', 'Safe to retry.', 'RFC 9110'],
  [409, 'Conflict', 'The request conflicts with the current state of the resource.', 'Edit conflicts, duplicate unique values (such as an email already registered), version mismatches.', 'Retry after resolving the conflict, for example by fetching the latest version.', 'RFC 9110'],
  [410, 'Gone', 'The resource was here but has been removed permanently.', 'Deleted content or retired API versions. Search engines drop it faster than a 404.', 'Cacheable by default.', 'RFC 9110'],
  [411, 'Length Required', 'The server requires a Content-Length header.', 'Uploads sent without a length when the server cannot accept chunked bodies.', '', 'RFC 9110'],
  [412, 'Precondition Failed', 'A condition in the request headers (If-Match, If-Unmodified-Since) was false.', 'Optimistic locking: the resource changed since the client read it.', 'Fetch the latest version and try again.', 'RFC 9110'],
  [413, 'Content Too Large', 'The request body is larger than the server allows.', 'Uploads over the size limit. Formerly called Payload Too Large.', 'A Retry-After header means the limit is temporary.', 'RFC 9110'],
  [414, 'URI Too Long', 'The URL is longer than the server will handle.', 'Huge query strings; move the data into a POST body.', 'Cacheable by default.', 'RFC 9110'],
  [415, 'Unsupported Media Type', 'The body format (Content-Type or Content-Encoding) is not supported.', 'Sending form data or XML to a JSON-only endpoint, or a missing Content-Type.', '', 'RFC 9110'],
  [416, 'Range Not Satisfiable', 'The requested byte range is outside the file.', 'A Range request that starts past the end. Send Content-Range: bytes */length.', '', 'RFC 9110'],
  [417, 'Expectation Failed', 'The server cannot meet the Expect header.', 'Rejecting Expect: 100-continue or other expectations.', '', 'RFC 9110'],
  [418, "I'm a teapot", 'An April Fools joke from the Hyper Text Coffee Pot Control Protocol.', 'Not for real APIs, although some sites use it to answer bots they want to refuse.', 'Reserved so it is never assigned a real meaning.', 'RFC 2324, RFC 9110'],
  [421, 'Misdirected Request', 'The request reached a server that cannot answer for this host name.', 'HTTP/2 connection reuse across hosts that share a certificate but not a server.', 'The client may retry on a new connection.', 'RFC 9110'],
  [422, 'Unprocessable Content', 'The syntax is fine but the content fails validation.', 'Well-formed JSON that breaks business rules: invalid email, end date before start date. Common in REST APIs (Rails, Laravel, FastAPI).', 'Do not retry unchanged.', 'RFC 9110'],
  [423, 'Locked', 'The resource is locked (WebDAV).', 'WebDAV locks, or records locked for editing by someone else.', '', 'RFC 4918'],
  [424, 'Failed Dependency', 'The action failed because another action it depended on failed (WebDAV).', 'Batch operations where one failure blocks the rest.', '', 'RFC 4918'],
  [425, 'Too Early', 'The server will not process a request that might be replayed.', 'TLS 1.3 early data (0-RTT) for requests that are not safe to replay.', 'The client can retry after the handshake completes.', 'RFC 8470'],
  [426, 'Upgrade Required', 'The server refuses to use the current protocol; the client must upgrade.', 'Requiring a newer protocol named in the Upgrade header, such as TLS or HTTP/2.', '', 'RFC 9110'],
  [428, 'Precondition Required', 'The server requires a conditional request.', 'Forcing clients to send If-Match so they cannot overwrite changes they have not seen (lost update problem).', '', 'RFC 6585'],
  [429, 'Too Many Requests', 'The client sent too many requests in a given time (rate limiting).', 'API rate limits and abuse protection.', 'Retry after the Retry-After header (seconds or a date); use exponential backoff.', 'RFC 6585'],
  [431, 'Request Header Fields Too Large', 'The headers, or one header, are too large.', 'Oversized cookies or tokens. Clearing cookies usually fixes it.', '', 'RFC 6585'],
  [451, 'Unavailable For Legal Reasons', 'The resource cannot be served for legal reasons.', 'Court orders, government censorship or sanctions. The number nods to the novel Fahrenheit 451.', 'Cacheable by default.', 'RFC 7725'],
  [500, 'Internal Server Error', 'The server hit an unexpected error.', 'Unhandled exceptions and bugs. Log the details on the server; do not leak stack traces to clients.', 'Retrying may work for idempotent requests (GET, PUT, DELETE).', 'RFC 9110'],
  [501, 'Not Implemented', 'The server does not support the functionality needed, usually the method.', 'An unknown HTTP method, or a feature not built yet.', 'Cacheable by default. Retrying will not help.', 'RFC 9110'],
  [502, 'Bad Gateway', 'A gateway or proxy got an invalid response from the upstream server.', 'Load balancers or CDNs when the app server crashed, closed the connection or sent garbage.', 'Usually temporary: retry with backoff.', 'RFC 9110'],
  [503, 'Service Unavailable', 'The server cannot handle the request right now.', 'Maintenance mode or overload. Search engines keep the page indexed if it is short-lived.', 'Send Retry-After; clients should retry later.', 'RFC 9110'],
  [504, 'Gateway Timeout', 'A gateway or proxy did not get a response from upstream in time.', 'Slow database queries or upstream APIs behind a proxy or CDN.', 'Retry with backoff; consider making long jobs asynchronous (202).', 'RFC 9110'],
  [505, 'HTTP Version Not Supported', 'The server does not support the HTTP version used in the request.', 'Very old or unknown protocol versions.', '', 'RFC 9110'],
  [506, 'Variant Also Negotiates', 'A content negotiation configuration error on the server (circular reference).', 'Misconfigured transparent content negotiation. Very rare.', '', 'RFC 2295'],
  [507, 'Insufficient Storage', 'The server cannot store what is needed to complete the request (WebDAV).', 'Disk or quota full during an upload or WebDAV operation.', 'May succeed later once space is freed.', 'RFC 4918'],
  [508, 'Loop Detected', 'The server found an infinite loop while processing (WebDAV).', 'WebDAV bindings that loop with Depth: infinity.', '', 'RFC 5842'],
  [510, 'Not Extended', 'Further extensions to the request are required (obsolete).', 'Part of the HTTP Extension Framework, which was never widely used. Marked historic.', '', 'RFC 2774'],
  [511, 'Network Authentication Required', 'The client must sign in to the network first.', 'Captive portals on hotel, airport or cafe Wi-Fi.', 'Must not be cached.', 'RFC 6585'],
];

export const STATUS = RAW.map(([code, name, meaning, use, notes, spec]) => ({ code, name, meaning, use, notes, spec, cat: String(code)[0] }));

/** Search by number, partial number (4, 40, 4xx), name or text. */
export function searchStatus(q, cat = '') {
  const s = String(q || '').trim().toLowerCase();
  return STATUS.filter((x) => {
    if (cat && x.cat !== cat) return false;
    if (!s) return true;
    if (/^\d{1,3}x{0,2}$/.test(s)) return String(x.code).startsWith(s.replace(/x/g, ''));
    return `${x.code} ${x.name} ${x.meaning} ${x.use}`.toLowerCase().includes(s);
  });
}
export const statusByCode = (code) => STATUS.find((x) => x.code === Number(code)) || null;
