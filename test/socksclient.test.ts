/* eslint-disable @typescript-eslint/no-explicit-any */
import {SocksClient} from '../src/client/socksclient';
import * as assert from 'assert';
import 'mocha';
import {SocksRemoteHost, SocksProxy} from '../src/common/constants';
import {SocksClientError, shuffleArray} from '../src/common/util';
import {
  validateSocksClientOptions,
  validateSocksClientChainOptions,
  ipv4ToInt32,
  int32ToIpv4,
  ipToBuffer,
} from '../src/common/helpers';
import * as net from 'net';
import { Address4, Address6 } from 'ip-address';

describe('Creating and parsing Socks UDP frames', () => {
  const packetData = Buffer.from([10, 12, 14, 16, 18, 20]);
  // prettier-ignore
  const validIPv4Frame = Buffer.from([0x0, 0x0, 0x0, 0x1, 0x1, 0x2, 0x3, 0x4, 0x0, 0x50, 0xa, 0xc, 0xe, 0x10, 0x12, 0x14]);
  // prettier-ignore
  const validIPv6Frame = Buffer.from([0x0, 0x0, 0x4, 0x4, 0x20, 0x1, 0xd, 0xb8, 0x85, 0xa3, 0x12, 0x34, 0x8a, 0x2e, 0x3,
                                      0x70, 0x73, 0x34, 0x18, 0x40, 0x0, 0x50, 0xa, 0xc, 0xe, 0x10, 0x12, 0x14]);
  // prettier-ignore
  const validHostnameFrame = Buffer.from([0x0, 0x0, 0x0, 0x3, 0xe, 0x77, 0x77, 0x77, 0x2e, 0x67, 0x6f, 0x6f, 0x67, 0x6c,
                                          0x65, 0x2e, 0x63, 0x6f, 0x6d, 0x0, 0x50, 0xa, 0xc, 0xe, 0x10, 0x12, 0x14]);

  const ipv4HostInfo = {
    host: '1.2.3.4',
    port: 80,
  };

  const ipv6HostInfo = {
    host: '2001:0db8:85a3:1234:8a2e:0370:7334:1840',
    port: 80,
  };

  const hostHostInfo = {
    host: 'www.google.com',
    port: 80,
  };

  const ipv4UDPFrame = SocksClient.createUDPFrame({
    remoteHost: ipv4HostInfo,
    data: packetData,
  });
  const ipv6UDPFrame = SocksClient.createUDPFrame({
    remoteHost: ipv6HostInfo,
    data: packetData,
    frameNumber: 4,
  });
  const hostnameUDPFrame = SocksClient.createUDPFrame({
    remoteHost: hostHostInfo,
    data: packetData,
  });

  it('should generate valid UDP frames', () => {
    assert.deepStrictEqual(ipv4UDPFrame, validIPv4Frame);
    assert.deepStrictEqual(ipv6UDPFrame, validIPv6Frame);
    assert.deepStrictEqual(hostnameUDPFrame, validHostnameFrame);
  });

  it('should parse generated UDP frames back to input values', () => {
    const parsedIPv4UDPFrame = SocksClient.parseUDPFrame(ipv4UDPFrame);
    const parsedIPv6UDPFrame = SocksClient.parseUDPFrame(ipv6UDPFrame);
    const parsedHostnameUDPFrame = SocksClient.parseUDPFrame(hostnameUDPFrame);

    // IPv4
    assert.deepStrictEqual(parsedIPv4UDPFrame.remoteHost, ipv4HostInfo);
    assert.deepStrictEqual(parsedIPv4UDPFrame.frameNumber, 0);
    assert.deepStrictEqual(parsedIPv4UDPFrame.data, packetData);

    // IPv6
    assert.deepStrictEqual(parsedIPv6UDPFrame.remoteHost, ipv6HostInfo);
    assert.deepStrictEqual(parsedIPv6UDPFrame.frameNumber, 4);
    assert.deepStrictEqual(parsedIPv6UDPFrame.data, packetData);

    // Hostname
    assert.deepStrictEqual(parsedHostnameUDPFrame.remoteHost, hostHostInfo);
    assert.deepStrictEqual(parsedHostnameUDPFrame.frameNumber, 0);
    assert.deepStrictEqual(parsedHostnameUDPFrame.data, packetData);
  });
});

describe('Validating SocksProxyOptions', () => {
  const socksRemoteHostValid: SocksRemoteHost = {
    host: '1.2.3.4',
    port: 1080,
  };

  const socksRemoteHostInvalidHost: SocksRemoteHost = {
    host: undefined,
    port: 1080,
  } as any;

  const socksremoteHostInvalidPort: SocksRemoteHost = {
    host: '1.2.3.4',
    port: undefined,
  } as any;

  const socksRemoteHostMaxLengthDomain: SocksRemoteHost = {
    host: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.com',
    port: 80,
  } as any;

  const socksCommandValid = 'connect';
  const socksCommandInvalid: any = 'other';

  const socksProxyValid: SocksProxy = {
    ipaddress: '1.2.3.4',
    port: 1080,
    type: 5,
  };

  const socksProxyInvalidIPAddress: SocksProxy = {
    ipaddress: undefined,
    port: 1080,
    type: 5,
  };

  const socksProxyValidHost: SocksProxy = {
    host: 'openinternetproxyfree.com',
    port: 1080,
    type: 5,
  };

  const socksProxyValidHostInvalidIPAddress: SocksProxy = {
    host: 'openinternetproxyfree.com',
    ipaddress: undefined,
    port: 1080,
    type: 5,
  };

  const socksProxyInvalidHost: SocksProxy = {
    host: undefined,
    port: 1080,
    type: 5,
  };

  const socksProxyInvalidCustomAuthMethod: SocksProxy = {
    host: 'openinternetproxyfree.com',
    port: 1080,
    type: 5,
    custom_auth_method: 0x10,
  };

  const socksProxyCustomAuthMissingOptions: SocksProxy = {
    host: 'openinternetproxyfree.com',
    port: 1080,
    type: 5,
    custom_auth_method: 0x80,
  };

  const socksProxyCustomAuthValidOptions: SocksProxy = {
    host: 'openinternetproxyfree.com',
    port: 1080,
    type: 5,
    custom_auth_method: 0x80,
    custom_auth_request_handler: async () => Buffer.from([1, 2, 3]),
    custom_auth_response_size: 2,
    custom_auth_response_handler: async (data) => data[1] === 0x01,
  };

  const invalidProxyType: any = 9;

  const socksProxyInvalidPortBounds: SocksProxy = {
    ipaddress: '1111:2222:3333:4444:5555:6666',
    port: 90000,
    type: 4,
  };

  const socksProxyInvalidPort: SocksProxy = {
    ipaddress: '1.2.3.4',
    port: undefined,
    type: 4,
  } as any;

  const socksProxyInvalidType: SocksProxy = {
    ipaddress: '1.2.3.4',
    port: 1080,
    type: invalidProxyType,
  };

  const socketValid = new net.Socket();
  const socketInvalid: any = 'something that is not a socket';
  const socksProxiesValid: SocksProxy[] = [socksProxyValid, socksProxyValid];
  const socksProxiesInvalidLength: SocksProxy[] = [socksProxyValid];
  const socksProxiesInvalid: any = 'not an array of proxies';
  const socksProxiesInvalidMixed: SocksProxy[] = [
    socksProxyValid,
    socksProxyInvalidIPAddress,
  ];

  it('should not throw an exception when passing valid options', () => {
    validateSocksClientOptions({
      proxy: socksProxyValid,
      command: socksCommandValid,
      destination: socksRemoteHostValid,
      timeout: 10000,
      existing_socket: socketValid,
    });
  });

  it('should not throw an exception when passing valid options with proxy host property', () => {
    validateSocksClientOptions({
      proxy: socksProxyValidHost,
      command: socksCommandValid,
      destination: socksRemoteHostValid,
      timeout: 10000,
      existing_socket: socketValid,
    });
  });

  it('should not throw an exception when passing valid options with proxy host property and invalid ipaddress property', () => {
    validateSocksClientOptions({
      proxy: socksProxyValidHostInvalidIPAddress,
      command: socksCommandValid,
      destination: socksRemoteHostValid,
      timeout: 10000,
      existing_socket: socketValid,
    });
  });

  it('should throw an exception when given an invalid proxy ip address', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyInvalidIPAddress,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given an invalid proxy host property', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyInvalidHost,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given an invalid proxy port (out of bounds)', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyInvalidPortBounds,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given an invalid proxy port', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyInvalidPort,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given an invalid proxy type', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyInvalidType,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given a invalid command', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyValid,
        command: socksCommandInvalid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given a invalid command (not accepted)', () => {
    assert.throws(() => {
      validateSocksClientOptions(
        {
          proxy: socksProxyValid,
          command: 'bind',
          destination: socksRemoteHostValid,
        },
        ['connect'],
      );
    }, SocksClientError);
  });

  it('should throw an exception when given a invalid destination host', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyValid,
        command: socksCommandValid,
        destination: socksRemoteHostInvalidHost,
      });
    }, SocksClientError);
  });

   it('should throw an exception when domain length exceeds 255 bytes', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyValid,
        command: socksCommandValid,
        destination: socksRemoteHostMaxLengthDomain,
      });
    }, SocksClientError);
  });

  it('should throw an exception when a SOCKS5 userId exceeds 255 bytes', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: {...socksProxyValid, userId: 'u'.repeat(256), password: 'p'},
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when a SOCKS5 password exceeds 255 bytes', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: {...socksProxyValid, userId: 'u', password: 'p'.repeat(256)},
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should count SOCKS5 userId and password length in UTF-8 bytes', () => {
    // 128 two-byte characters = 256 bytes.
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: {...socksProxyValid, userId: 'é'.repeat(128), password: 'p'},
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: {...socksProxyValid, userId: 'u', password: 'é'.repeat(128)},
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    }, SocksClientError);
  });

  it('should accept a SOCKS5 userId and password of 255 bytes', () => {
    assert.doesNotThrow(() => {
      validateSocksClientOptions({
        proxy: {
          ...socksProxyValid,
          userId: 'u'.repeat(255),
          password: 'p'.repeat(255),
        },
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    });
  });

  it('should accept a SOCKS4 userId longer than 255 bytes', () => {
    assert.doesNotThrow(() => {
      validateSocksClientOptions({
        proxy: {...socksProxyValid, type: 4, userId: 'u'.repeat(256)},
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    });
  });

  it('should throw an exception when given a invalid destination port', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyValid,
        command: socksCommandValid,
        destination: socksremoteHostInvalidPort,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given an invalid timeout', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyValid,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        timeout: -1,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given an invalid existing_socket', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyValid,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        existing_socket: socketInvalid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given a custom_auth_method with an invalid value', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyInvalidCustomAuthMethod,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    });
  });

  it('should throw an exception when custom_auth_method is present but not all the custom auth options are set', () => {
    assert.throws(() => {
      validateSocksClientOptions({
        proxy: socksProxyCustomAuthMissingOptions,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    });
  });

  it('should not throw an exception when all custom auth methods are set', () => {
    assert.doesNotThrow(() => {
      validateSocksClientOptions({
        proxy: socksProxyCustomAuthValidOptions,
        command: socksCommandValid,
        destination: socksRemoteHostValid,
      });
    });
  });

  it('should not throw an exception when given valid options (chaining)', () => {
    validateSocksClientChainOptions({
      command: socksCommandValid,
      destination: socksRemoteHostValid,
      timeout: 10000,
      proxies: socksProxiesValid,
    });
  });

  it('should throw an exception when given invalid socks proxies (length)', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        timeout: 10000,
        proxies: socksProxiesInvalidLength,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given invalid socks proxies (invalid socks proxy mixed in)', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        timeout: 10000,
        proxies: socksProxiesInvalidMixed,
      });
    }, SocksClientError);
  });

  it('should throw an exception when a chained SOCKS5 proxy password exceeds 255 bytes', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        timeout: 10000,
        proxies: [
          socksProxyValid,
          {...socksProxyValid, userId: 'u', password: 'p'.repeat(256)},
        ],
      });
    }, SocksClientError);
  });

  it('should throw an exception when given invalid socks proxies (invalid)', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        timeout: 10000,
        proxies: socksProxiesInvalid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given invalid socks command (non connect)', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandInvalid,
        destination: socksRemoteHostValid,
        timeout: 10000,
        proxies: socksProxiesValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given invalid timeout value', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandValid,
        destination: socksRemoteHostValid,
        timeout: -1000,
        proxies: socksProxiesValid,
      });
    }, SocksClientError);
  });

  it('should throw an exception when given invalid socks destination', () => {
    assert.throws(() => {
      validateSocksClientChainOptions({
        command: socksCommandValid,
        destination: socksRemoteHostInvalidHost,
        timeout: 10000,
        proxies: socksProxiesValid,
      });
    }, SocksClientError);
  });
});

describe('SocksClient', () => {
  describe('createConnection', () => {
    it('should call the callback with an error when options validation fails and callback is provided', () => {
      SocksClient.createConnection(
        {
          destination: {
            host: '1.2.3.4',
            port: 1234,
          },
          proxy: {
            host: '1.2.3.4',
            port: 1080,
            type: 4,
          },
          command: 'fake' as any,
        },
        (err: Error | null) => {
          assert(err instanceof SocksClientError);
        },
      );
    });

    it('should reject promise when options validation fails and callback is not provided', async () => {
      assert.rejects(
        async () => {
          await SocksClient.createConnection({
            destination: {
              host: '1.2.3.4',
              port: 1234,
            },
            proxy: {
              host: '1.2.3.4',
              port: 1080,
              type: 4,
            },
            command: 'fake' as any,
          });
        },
        (err) => {
          assert(err instanceof SocksClientError);
          return true;
        },
      );
    });
  });

  describe('createConnection with SOCKS5 credentials over 255 bytes', () => {
    it('should reject instead of throwing from the socket data handler', async () => {
      // A proxy that picks username/password auth (0x02).
      const server = net.createServer((socket) => {
        socket.once('data', () => socket.write(Buffer.from([0x05, 0x02])));
      });
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
      );
      const {port} = server.address() as net.AddressInfo;

      try {
        await assert.rejects(
          SocksClient.createConnection({
            destination: {host: 'example.com', port: 80},
            proxy: {
              host: '127.0.0.1',
              port,
              type: 5,
              userId: 'u'.repeat(256),
              password: 'p',
            },
            command: 'connect',
            timeout: 2000,
          }),
          (err) => err instanceof SocksClientError,
        );
      } finally {
        server.close();
      }
    });
  });

  describe('createConnection with a non-ASCII SOCKS5 destination hostname', () => {
    it('should send the hostname length in UTF-8 bytes', async () => {
      // 'bücher.example' is 14 characters but 15 bytes in UTF-8.
      const host = 'bücher.example';
      let request: Buffer | undefined;

      // A proxy that picks no auth (0x00), then records the command request.
      const server = net.createServer((socket) => {
        socket.once('data', () => {
          socket.once('data', (data: Buffer) => {
            request = data;
            socket.destroy();
          });
          socket.write(Buffer.from([0x05, 0x00]));
        });
      });
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
      );
      const {port} = server.address() as net.AddressInfo;

      try {
        await SocksClient.createConnection({
          destination: {host, port: 443},
          proxy: {host: '127.0.0.1', port, type: 5},
          command: 'connect',
          timeout: 2000,
        }).catch((): void => undefined);
      } finally {
        server.close();
      }

      assert(request, 'the proxy did not receive a command request');
      // VER CMD RSV ATYP LEN HOST PORT
      const hostLength = request[4];
      assert.strictEqual(hostLength, Buffer.byteLength(host));
      assert.strictEqual(request.length, 5 + hostLength + 2);
      assert.strictEqual(request.toString('utf8', 5, 5 + hostLength), host);
      assert.strictEqual(request.readUInt16BE(5 + hostLength), 443);
    });
  });

  describe('createConnectionChain', () => {
    it('should call the callback with an error when options validation fails and callback is provided', () => {
      SocksClient.createConnectionChain(
        {
          destination: {
            host: '1.2.3.4',
            port: 1234,
          },
          proxies: [
            {
              host: '1.2.3.4',
              port: 1080,
              type: 4,
            },
            {
              host: '2.3.4.5',
              port: 1080,
              type: 4,
            },
          ],
          command: 'fake' as any,
        },
        (err: Error | null) => {
          assert(err instanceof SocksClientError);
        },
      );
    });

    it('should reject promise when options validation fails and callback is not provided', async () => {
      assert.rejects(
        async () => {
          await SocksClient.createConnectionChain({
            destination: {
              host: '1.2.3.4',
              port: 1234,
            },
            proxies: [
              {
                host: '1.2.3.4',
                port: 1080,
                type: 4,
              },
              {
                host: '2.3.4.5',
                port: 1080,
                type: 4,
              },
            ],
            command: 'fake' as any,
          });
        },
        (err) => {
          assert(err instanceof SocksClientError);
          return true;
        },
      );
    });
  });

  describe('bound address 0.0.0.0 with the proxy set by host', () => {
    // Starts a fake proxy that answers each request with the next reply.
    async function startProxy(replies: Buffer[]) {
      const sockets: net.Socket[] = [];
      const server = net.createServer((socket) => {
        sockets.push(socket);
        socket.on('data', () => {
          const reply = replies.shift();
          if (reply) {
            socket.write(reply);
          }
        });
      });
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
      );
      const {port} = server.address() as net.AddressInfo;
      const close = () => {
        sockets.forEach((socket) => socket.destroy());
        server.close();
      };
      return {port, close};
    }

    it('should use the proxy host for a SOCKS4 BIND reply', async () => {
      // VN CD PORT(4321) IP(0.0.0.0)
      const {port, close} = await startProxy([
        Buffer.from([0x00, 0x5a, 0x10, 0xe1, 0, 0, 0, 0]),
      ]);

      const client = new SocksClient({
        destination: {host: '0.0.0.0', port: 0},
        proxy: {host: '127.0.0.1', port, type: 4},
        command: 'bind',
        timeout: 2000,
      });

      try {
        const remoteHost = await new Promise<SocksRemoteHost>(
          (resolve, reject) => {
            client.once('bound', (info) => resolve(info.remoteHost));
            client.once('error', reject);
            client.connect();
          },
        );
        assert.deepStrictEqual(remoteHost, {host: '127.0.0.1', port: 4321});
      } finally {
        close();
      }
    });

    it('should use the proxy host for a SOCKS5 ASSOCIATE reply', async () => {
      const {port, close} = await startProxy([
        // VER METHOD(no auth)
        Buffer.from([0x05, 0x00]),
        // VER REP RSV ATYP(IPv4) ADDR(0.0.0.0) PORT(4321)
        Buffer.from([0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0x10, 0xe1]),
      ]);

      const client = new SocksClient({
        destination: {host: '0.0.0.0', port: 0},
        proxy: {host: '127.0.0.1', port, type: 5},
        command: 'associate',
        timeout: 2000,
      });

      try {
        const remoteHost = await new Promise<SocksRemoteHost>(
          (resolve, reject) => {
            client.once('established', (info) => resolve(info.remoteHost));
            client.once('error', reject);
            client.connect();
          },
        );
        assert.deepStrictEqual(remoteHost, {host: '127.0.0.1', port: 4321});
      } finally {
        close();
      }
    });
  });
});

describe('SOCKS5 final handshake errors', () => {
  async function startProxy(replies: Buffer[]) {
    const sockets: net.Socket[] = [];
    const server = net.createServer((socket) => {
      sockets.push(socket);
      socket.on('data', () => {
        const reply = replies.shift();
        if (reply) {
          socket.write(reply);
        }
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const {port} = server.address() as net.AddressInfo;
    const close = () => {
      sockets.forEach((socket) => socket.destroy());
      server.close();
    };
    return {port, close};
  }

  async function connectAndGetError(replies: Buffer[]) {
    const {port, close} = await startProxy(replies);
    const client = new SocksClient({
      destination: {host: '1.2.3.4', port: 80},
      proxy: {host: '127.0.0.1', port, type: 5},
      command: 'connect',
      timeout: 2000,
    });

    try {
      return await new Promise<Error>((resolve, reject) => {
        client.once('error', resolve);
        client.once('established', () =>
          reject(new Error('Expected the connection to fail')),
        );
        client.connect();
      });
    } finally {
      close();
    }
  }

  it('should report an invalid reply version as an invalid handshake response', async () => {
    const err = await connectAndGetError([
      // VER METHOD(no auth)
      Buffer.from([0x05, 0x00]),
      // Invalid VER(0x04), REP(ConnectionRefused), RSV ATYP(IPv4) ADDR PORT
      Buffer.from([0x04, 0x05, 0x00, 0x01, 0, 0, 0, 0, 0, 0]),
    ]);

    assert.match(
      err.message,
      /^Received invalid Socks5 final handshake response/,
    );
    assert.doesNotMatch(err.message, /Socks5 proxy rejected connection/);
  });

  it('should report a valid reply with a failure status as a proxy refusal', async () => {
    const err = await connectAndGetError([
      // VER METHOD(no auth)
      Buffer.from([0x05, 0x00]),
      // VER(0x05), REP(ConnectionRefused), RSV ATYP(IPv4) ADDR PORT
      Buffer.from([0x05, 0x05, 0x00, 0x01, 0, 0, 0, 0, 0, 0]),
    ]);

    assert.equal(
      err.message,
      'Socks5 proxy rejected connection - ConnectionRefused',
    );
  });
});

describe('utils', () => {
  it('should shuffle an array', () => {
    const arr = [1, 2, 3, 4, 5, 6];
    const arrCopy = [...arr];

    // Stub Math.random so the shuffle is deterministic. A real shuffle can
    // (rarely) produce the original order, which made this test flaky.
    const originalRandom = Math.random;
    Math.random = () => 0;

    try {
      shuffleArray(arrCopy);
    } finally {
      Math.random = originalRandom;
    }

    assert.notDeepStrictEqual(arr, arrCopy);
    assert.deepStrictEqual(arr, [...arrCopy].sort((a, b) => a - b));
  });

  it("should convert between int32 and ipv4 string", () => {
    const ipAddr = "1.2.3.4";
    const ipLong = ipv4ToInt32(ipAddr);
    assert.equal(int32ToIpv4(ipLong), ipAddr);
  });

  it('converts a valid IPv4 address to a Buffer correctly', () => {
    const ip = '192.168.1.1';
    const expectedBuffer = Buffer.from(new Address4(ip).toArray());
    assert.deepEqual(expectedBuffer, ipToBuffer(ip));
  });

  it('converts a valid IPv6 address to a Buffer correctly', () => {
    const ip = '2001:0db8:85a3:0000:0000:8a2e:0370:7334';
    const expectedBuffer = Buffer.from(new Address6(ip).toByteArray());
    assert.deepEqual(expectedBuffer, ipToBuffer(ip));
  });
});
