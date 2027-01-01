package com.sdas;

import java.io.IOException;
import java.net.Socket;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		useMainMethod = SpringBootTest.UseMainMethod.ALWAYS)
class SdasApplicationTests {

	@Test
	void startsWebServer(@LocalServerPort int port) throws IOException {
		try (Socket connection = new Socket("127.0.0.1", port)) {
			assertTrue(connection.isConnected());
		}
	}
}
