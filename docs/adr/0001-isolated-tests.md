# 0001 · Own the test database lifecycle

Accepted. A database name or environment label cannot establish ownership. Each run initializes an empty PostgreSQL cluster in a private directory, disables TCP and checks the socket, caller, empty schema and unique run marker before loading test files. No application .env is needed. Shared fixtures never point at a remote branch. This trades a short initialization cost and local PostgreSQL binary dependency for independent jobs and safe cleanup. CI uses the same command.
