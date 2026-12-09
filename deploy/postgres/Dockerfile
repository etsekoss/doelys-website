FROM postgres:18
COPY --chown=postgres:postgres init.sh /docker-entrypoint-initdb.d/10-doelys.sh
RUN chmod 755 /docker-entrypoint-initdb.d/10-doelys.sh
