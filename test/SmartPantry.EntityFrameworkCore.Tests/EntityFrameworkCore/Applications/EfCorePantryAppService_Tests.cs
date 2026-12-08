using SmartPantry.Pantries;
using Xunit;

namespace SmartPantry.EntityFrameworkCore.Applications;

[Collection(SmartPantryTestConsts.CollectionDefinitionName)]
public class EfCorePantryAppService_Tests
    : PantryAppService_Tests<SmartPantryEntityFrameworkCoreTestModule>
{
}
