"""Starts the server in the container: python -m blackout"""

import socket

import uvicorn

# Linux keeps up to several MB per connection for slow visitors, and that counts as our memory.
# With this limit, many people can load the model at the same time in a small container.
SEND_BUFFER = 64 * 1024


def main() -> None:
    config = uvicorn.Config(
        "blackout.app:create_app", factory=True, server_header=False, access_log=False
    )
    with socket.create_server(("0.0.0.0", 8200), backlog=256) as listener:  # noqa: S104
        # New connections take this over from the listening socket.
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, SEND_BUFFER)
        uvicorn.Server(config).run(sockets=[listener])


if __name__ == "__main__":
    main()
