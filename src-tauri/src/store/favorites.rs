use super::fsio::{default_schema_version, now_unix, read_json_or_default, write_json, SCHEMA_VERSION};
use super::{Store, StoreError};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

pub(crate) const FILE: &str = "favorites.json";

/// What can be favorited as an entity (tracks stay in track_state).
const KINDS: [&str; 8] = [
    "playlist", "album", "artist", "tag", "genre", "year", "albumArtist", "folder",
];

/// `.aivys/favorites.json`: artists, albums, genres, … marked as favorites.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FavoritesDoc {
    #[serde(default = "default_schema_version")]
    pub(crate) schema_version: u32,
    #[serde(default)]
    pub(crate) items: Vec<FavoriteDef>,
    #[serde(default)]
    pub(crate) updated_at: u64,
    #[serde(flatten)]
    pub(crate) extra: Map<String, Value>,
}

impl Default for FavoritesDoc {
    fn default() -> Self {
        FavoritesDoc {
            schema_version: SCHEMA_VERSION,
            items: Vec::new(),
            updated_at: 0,
            extra: Map::new(),
        }
    }
}

/// One favorited entity by kind and key. Unfavoriting keeps a tombstone.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FavoriteDef {
    pub(crate) kind: String,
    pub(crate) key: String,
    #[serde(default)]
    pub(crate) favorited_at: u64,
    #[serde(default)]
    pub(crate) updated_at: u64,
    #[serde(default)]
    pub(crate) deleted_at: Option<u64>,
    #[serde(flatten)]
    pub(crate) extra: Map<String, Value>,
}

impl FavoriteDef {
    fn is(&self, kind: &str, key: &str) -> bool {
        self.kind == kind && self.key == key
    }
}

/// What is currently favorited (not unfavorited since).
pub(crate) fn list(store: &Store) -> Result<Vec<FavoriteDef>, StoreError> {
    let doc: FavoritesDoc = read_json_or_default(&store.path(FILE))?.doc;
    Ok(doc.items.into_iter().filter(|item| item.deleted_at.is_none()).collect())
}

/// Favorite or unfavorite the `kind` entity at `key`; returns the active list.
pub(crate) fn set(store: &Store, kind: &str, key: &str, favorite: bool) -> Result<Vec<FavoriteDef>, StoreError> {
    if !KINDS.contains(&kind) {
        return Err(StoreError::Invalid(format!("cannot favorite a {kind}")));
    }
    // Root folder "" is a valid key for folders.
    if key.is_empty() && kind != "folder" {
        return Err(StoreError::Invalid("favorite key is empty".to_owned()));
    }
    let path = store.path(FILE);
    let mut doc = read_json_or_default::<FavoritesDoc>(&path)?.writable(&path)?;
    let now = now_unix();
    match doc.items.iter_mut().find(|item| item.is(kind, key)) {
        Some(item) => {
            if favorite && item.deleted_at.is_some() {
                item.favorited_at = now;
            }
            item.deleted_at = if favorite { None } else { Some(now) };
            item.updated_at = now;
        }
        None if favorite => doc.items.push(FavoriteDef {
            kind: kind.to_owned(),
            key: key.to_owned(),
            favorited_at: now,
            updated_at: now,
            deleted_at: None,
            extra: Map::new(),
        }),
        None => {}
    }
    doc.schema_version = SCHEMA_VERSION;
    doc.updated_at = now;
    write_json(&path, &doc)?;
    list(store)
}

/// Merge strategy: union by kind and key; newer `updatedAt` wins as a whole.
pub(crate) fn merge(a: FavoritesDoc, b: FavoritesDoc) -> FavoritesDoc {
    let mut merged = FavoritesDoc {
        updated_at: a.updated_at.max(b.updated_at),
        ..a
    };
    for other in b.items {
        match merged.items.iter_mut().find(|item| item.is(&other.kind, &other.key)) {
            Some(item) if other.updated_at > item.updated_at => *item = other,
            Some(_) => {}
            None => merged.items.push(other),
        }
    }
    merged
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::test_support::TempLibrary;

    fn item(kind: &str, key: &str, updated_at: u64, deleted_at: Option<u64>) -> FavoriteDef {
        FavoriteDef {
            kind: kind.to_owned(),
            key: key.to_owned(),
            favorited_at: 1,
            updated_at,
            deleted_at,
            extra: Map::new(),
        }
    }

    #[test]
    fn favorite_unfavorite_and_again() {
        let lib = TempLibrary::new();
        let store = lib.open();
        assert!(list(&store).unwrap().is_empty());

        set(&store, "album", "a\u{1f}b", true).unwrap();
        set(&store, "genre", "rock", true).unwrap();
        let active = set(&store, "album", "a\u{1f}b", false).unwrap();
        assert_eq!(active.len(), 1);
        assert_eq!(active[0].kind, "genre");

        let active = set(&store, "album", "a\u{1f}b", true).unwrap();
        assert_eq!(active.len(), 2);
        let raw: FavoritesDoc = read_json_or_default(&store.path(FILE)).unwrap().doc;
        assert_eq!(raw.items.len(), 2, "favoriting again reuses the entry");

        assert!(set(&store, "format", "mp3", true).is_err());
        assert!(set(&store, "tag", "", true).is_err());
        assert!(set(&store, "folder", "", true).is_ok());
    }

    #[test]
    fn merge_keeps_the_newest_per_item() {
        let a = FavoritesDoc {
            items: vec![item("tag", "1", 10, None), item("album", "x", 10, None)],
            ..FavoritesDoc::default()
        };
        let b = FavoritesDoc {
            items: vec![item("tag", "1", 20, Some(20)), item("artist", "y", 5, None)],
            ..FavoritesDoc::default()
        };
        let merged = merge(a, b);
        assert_eq!(merged.items.len(), 3);
        assert_eq!(merged.items[0].deleted_at, Some(20));
        assert_eq!(merged.items[1].key, "x");
        assert_eq!(merged.items[2].kind, "artist");
    }
}
