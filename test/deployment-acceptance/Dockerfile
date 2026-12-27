FROM mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579

WORKDIR /acceptance
USER root
RUN npm install --global --ignore-scripts --no-audit --no-fund @playwright/test@1.65.1 \
  && mkdir -p /acceptance/node_modules/@playwright \
  && ln -s "$(npm root --global)/@playwright/test" /acceptance/node_modules/@playwright/test

COPY playwright.acceptance.config.ts tsconfig.base.json ./
COPY test/deployment-acceptance ./test/deployment-acceptance

ENV HOME=/tmp
ENV ACCEPTANCE_REPORT_DIR=/reports
RUN mkdir -p /reports /tmp/sekai-viewer-acceptance \
  && chown -R pwuser:pwuser /reports /tmp/sekai-viewer-acceptance \
  && chmod 1777 /tmp /tmp/sekai-viewer-acceptance

USER pwuser
ENTRYPOINT ["playwright", "test", "--config", "playwright.acceptance.config.ts"]
