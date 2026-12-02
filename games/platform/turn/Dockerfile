FROM alpine:3.24.4

RUN apk add --no-cache nftables

COPY platform/turn/turnserver.conf platform/turn/traffic-limit.conf platform/turn/traffic-limit.sh /etc/turn-traffic-limit/

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/bin/sh", "/etc/turn-traffic-limit/traffic-limit.sh", "check"]

ENTRYPOINT ["/bin/sh", "/etc/turn-traffic-limit/traffic-limit.sh"]
