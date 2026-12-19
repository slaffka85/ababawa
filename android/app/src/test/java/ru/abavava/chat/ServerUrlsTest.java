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
    public void emptySavedUrlUsesBuildDefault() {
        assertEquals(
                ServerUrls.PRODUCTION_SERVER_URL,
                ServerUrls.resolve("", ServerUrls.PRODUCTION_SERVER_URL));
        assertEquals(
                "http://10.0.2.2:5174",
                ServerUrls.resolve("  ", "http://10.0.2.2:5174"));
    }

    @Test
    public void migratesLegacyLanAndTypoHosts() {
        assertTrue(ServerUrls.isReplacedDefault("https://192.168.1.222:5174/"));
        assertTrue(ServerUrls.isReplacedDefault("https://abavava.tssv85.com"));
        assertEquals(
                ServerUrls.PRODUCTION_SERVER_URL,
                ServerUrls.resolve("https://abavava.tssv85.com", ServerUrls.PRODUCTION_SERVER_URL));
        assertEquals(
                ServerUrls.PRODUCTION_SERVER_URL,
                ServerUrls.resolve("https://192.168.1.222:5174", ServerUrls.PRODUCTION_SERVER_URL));
    }

    @Test
    public void keepsExplicitLocalOverride() {
        assertFalse(ServerUrls.isReplacedDefault("https://192.168.1.10:5174"));
        assertEquals(
                "https://192.168.1.10:5174",
                ServerUrls.resolve("https://192.168.1.10:5174/", ServerUrls.PRODUCTION_SERVER_URL));
        assertEquals("http://10.0.2.2:5174", ServerUrls.normalize("10.0.2.2:5174"));
    }
}
