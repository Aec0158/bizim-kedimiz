using System;
using System.Linq;
using System.Reflection;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// Düzen deposunu bulur: önce (varsa) Firebase katmanının statik kayıt noktası
    /// <c>HouseServices.Layout</c>, yoksa cihazdaki <see cref="LocalLayoutStore"/>.
    /// Derleme bağımlılığı olmasın diye kayıt noktası yansıma ile aranır.
    /// </summary>
    public static class LayoutStoreLocator
    {
        private static MemberInfo registration;
        private static bool searched;
        private static ILayoutStore local;

        /// <summary>Testler için: sıfırdan başka bir depo zorla.</summary>
        public static ILayoutStore Override { get; set; }

        public static ILayoutStore Get()
        {
            if (Override != null)
                return Override;
            var registered = Registered();
            if (registered != null)
                return registered;
            return local ??= new LocalLayoutStore();
        }

        public static void ResetForTests()
        {
            Override = null;
            local = null;
        }

        private static ILayoutStore Registered()
        {
            if (!searched)
            {
                searched = true;
                const BindingFlags flags = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static;
                registration = AppDomain.CurrentDomain.GetAssemblies()
                    .SelectMany(SafeTypes)
                    .Where(t => t.Name == "HouseServices")
                    .SelectMany(t => t.GetMembers(flags))
                    .FirstOrDefault(m => m.Name == "Layout" &&
                        ((m is PropertyInfo p && typeof(ILayoutStore).IsAssignableFrom(p.PropertyType)) ||
                         (m is FieldInfo f && typeof(ILayoutStore).IsAssignableFrom(f.FieldType))));
            }
            try
            {
                return registration switch
                {
                    PropertyInfo p => p.GetValue(null) as ILayoutStore,
                    FieldInfo f => f.GetValue(null) as ILayoutStore,
                    _ => null
                };
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static Type[] SafeTypes(Assembly assembly)
        {
            try { return assembly.GetTypes(); }
            catch (ReflectionTypeLoadException e) { return e.Types.Where(t => t != null).ToArray(); }
        }
    }
}
