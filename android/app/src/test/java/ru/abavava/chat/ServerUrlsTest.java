package ru.abavava.chat;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ServerUrlsTest {
    @Test
    public void productionDefaultIsLiveVpsOrigin() {
        assertEquals("https://ababawa.tssv85.com", ServerUrls.PRODUCTION_SERVER_URL);
    }

    @Test
    public void productionOriginUsesHttpsWithoutTrailingSlash() {
        assertTrue(ServerUrls.PRODUCTION_SERVER_URL.startsWith("https://"));
        assertFalse(ServerUrls.PRODUCTION_SERVER_URL.endsWith("/"));
        assertEquals("ababawa.tssv85.com", ServerUrls.PRODUCTION_SERVER_URL.substring("https://".length()));
    }
}
