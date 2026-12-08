package no.kartverket.geonorge.kartkatalog.auth

import com.dehnes.kotlinvalkey.commands.string.SetExpiration.Ex
import com.dehnes.kotlinvalkey.core.ValkeyCredentials
import com.dehnes.kotlinvalkey.extentions.generic.del
import com.dehnes.kotlinvalkey.extentions.string.getString
import com.dehnes.kotlinvalkey.extentions.string.set
import com.dehnes.kotlinvalkey.pool.ValkeyConnectionPool
import io.ktor.server.auth.oidc.OidcToken
import io.ktor.server.sessions.SessionStorage
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import java.net.InetSocketAddress

class SessionStorageShared(
    private val json: Json = Json { ignoreUnknownKeys = true },
    cacheHost: String,
    cachePassword: String,
    private val cacheUserExpiry: Long,
) : SessionStorage {
    private val connPool =
        ValkeyConnectionPool(
            addr = InetSocketAddress(cacheHost, 6379),
            credentials = ValkeyCredentials(username = "default", password = cachePassword),
        )

    override suspend fun write(
        id: String,
        value: String,
    ) {
        connPool.set(id, value, expiration = Ex(cacheUserExpiry))
    }

    override suspend fun read(id: String): String {
        // Ktor treats NoSuchElementException as "no session" rather than an error
        val value = connPool.getString(id) ?: throw NoSuchElementException("Session $id not found")
        try {
            json.decodeFromString(OidcToken.Id.serializer(), value)
        } catch (e: SerializationException) {
            connPool.del(id)
            throw InvalidGeoIdSessionException("Ugyldig eller utdatert GeoID-sesjon", e)
        }
        return value
    }

    override suspend fun invalidate(id: String) {
        connPool.del(id)
    }
}
