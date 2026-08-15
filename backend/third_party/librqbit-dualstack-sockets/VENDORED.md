# Vendored librqbit dual-stack sockets

Upstream: `https://github.com/ikatson/librqbit-dualstack-sockets`

Upstream crate: `librqbit-dualstack-sockets` 0.7.0

## Why this fork exists

Windows reports ICMP UDP `PORT_UNREACHABLE` and `NET_UNREACHABLE` responses as
`WSAECONNRESET` or `WSAENETRESET` on a later receive by default. Public DHT and
uTP traffic routinely encounters stale or unreachable nodes, so these expected
network responses terminated rqbit's shared receive loops and prevented
subsequent metadata discovery or piece transfer.

Windows also reports `WSAEMSGSIZE` when a received datagram does not fit the
caller's buffer. The offending datagram has already been discarded, so this is
a packet-level input problem rather than a socket failure. Public DHT traffic
can contain malformed or unexpectedly large datagrams; propagating the error
would terminate discovery for all torrents in the process.

Every UDP socket disables these reports with Microsoft's `SIO_UDP_CONNRESET`
and `SIO_UDP_NETRESET` controls before it is bound or handed to Tokio.
Individual unreachable nodes remain ordinary unanswered requests; the shared
DHT and uTP dispatchers stay alive. Oversized datagrams are discarded and the
same receive call waits for the next packet. Windows-only regression tests
cover both a closed local UDP port and an oversized datagram followed by a
valid packet.

## Maintenance invariant

Keep this fork aligned with 0.7.0 except for the documented Windows socket
controls, oversized-datagram receive behavior, and their tests. Remove the
patch after a qualified upstream release has equivalent behavior.

## Tradeoff

The patch contains one small Windows FFI call through `windows-sys`. Failing to
apply the control is treated as socket initialization failure rather than
silently running a DHT receiver known to terminate under normal network input.
