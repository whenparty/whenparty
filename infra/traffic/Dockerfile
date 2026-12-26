FROM alpine:3.24.4

RUN apk add --no-cache nftables

COPY traffic-limit.conf traffic-limit.sh /etc/traffic-limit/

HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/bin/sh", "/etc/traffic-limit/traffic-limit.sh", "check"]

ENTRYPOINT ["/bin/sh", "/etc/traffic-limit/traffic-limit.sh"]
