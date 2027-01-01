| Variable               | Default | Description                                          |
|------------------------|---------|------------------------------------------------------|
| `RATE_LIMIT_MAX`       | `100`   | Requests per client IP per window                    |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Window length in milliseconds                        |
| `TRUST_PROXY`          | empty   | Proxies allowed to set `X-Forwarded-For` (see below) |

Set `TRUST_PROXY` only when the backend runs behind a reverse proxy or load balancer (nginx, a cloud load balancer, a hosting platform's proxy); without it every request seems to come from the proxy, so all clients share one limit. List the proxy addresses or subnets, comma-separated: `uniquelocal` covers the private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), `loopback` a proxy on the same host.
